// Recent-sales API for the Card Lookup. Used by three things, so it is plain JS with no Node or browser APIs:
//   - the Cloudflare Worker (worker/index.js), which serves it at /api on the live site
//   - the Vite dev server (vite.config.js), so `npm run dev` has the same API
//   - the browser, as a fallback when no API answers (for example `npm run preview`)
//
//   GET  /api/cards/:apiId/sales          -> the last 5 sales of a card (?limit=1..20)
//   POST /api/cards/:apiId/sales          -> record a sale { price, condition, channel?, vendor? }
//
// Sales come from Gempack's own orders (recorded at checkout). Until a card has 5 recorded sales,
// the rest of the list is filled with sample sales built from the card's market price, and each
// of those is marked `sample: true` so the page can label it.
import cardData from '../src/data/pokemon-api.json'

export const CONDITIONS = { 'Near Mint': 1, 'Lightly Played': 0.85, 'Moderately Played': 0.65 }
const KEEP = 50 // sales kept per card
const DAY = 86_400_000

const cards = new Map(cardData.cards.map((c) => [c.apiId, c]))
export const knownCard = (apiId) => cards.has(apiId)

// ---------- storage ----------

// Cloudflare KV namespace bound as SALES (see wrangler.jsonc). One key per card.
export const kvStore = (kv) => ({
  get: async (apiId) => (await kv.get(`sales:${apiId}`, 'json')) ?? [],
  put: (apiId, sales) => kv.put(`sales:${apiId}`, JSON.stringify(sales)),
})

// In memory: used by the dev server, and by the Worker when no KV namespace is bound
// (then sales last only as long as that Worker instance).
export const memoryStore = () => {
  const map = new Map()
  return {
    get: async (apiId) => map.get(apiId) ?? [],
    put: async (apiId, sales) => void map.set(apiId, sales),
  }
}

// ---------- sample sales ----------

// Stable per card and day, so a refresh shows the same list
function seeded(str) {
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

export function sampleSales(apiId, count, before = Date.now()) {
  const card = cards.get(apiId)
  if (!card || count <= 0) return []
  const today = Math.floor(before / DAY) * DAY
  const rand = seeded(`${apiId}:${today}`)
  const names = Object.keys(CONDITIONS)
  const out = []
  let at = before
  for (let i = 0; i < count; i++) {
    at -= (0.4 + rand() * 4) * DAY
    const r = rand()
    const condition = r < 0.65 ? names[0] : r < 0.9 ? names[1] : names[2]
    const price = Math.max(0.1, Math.round(card.marketPrice * CONDITIONS[condition] * (0.88 + rand() * 0.24) * 100) / 100)
    out.push({ id: `sample-${apiId}-${i}`, price, condition, soldAt: new Date(at).toISOString(), channel: 'Sample', sample: true })
  }
  return out
}

// ---------- handlers ----------

export async function recentSales(store, apiId, limit = 5) {
  const recorded = (await store.get(apiId)).slice(0, limit)
  const oldest = recorded.length ? Date.parse(recorded[recorded.length - 1].soldAt) : Date.now()
  const samples = sampleSales(apiId, limit - recorded.length, oldest)
  const card = cards.get(apiId)
  return {
    apiId,
    name: card.name,
    marketPrice: card.marketPrice,
    recorded: recorded.length,
    sales: [...recorded, ...samples],
  }
}

export async function recordSale(store, apiId, body) {
  const price = Number(body?.price)
  if (!(price > 0 && price < 1_000_000)) return { error: 'price must be a number above 0' }
  if (!(body.condition in CONDITIONS)) return { error: `condition must be one of: ${Object.keys(CONDITIONS).join(', ')}` }
  const clean = (s) => (typeof s === 'string' ? s.slice(0, 60) : undefined)
  const sale = {
    id: `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    price: Math.round(price * 100) / 100,
    condition: body.condition,
    soldAt: new Date().toISOString(),
    channel: clean(body.channel) ?? 'Gempack',
    ...(clean(body.vendor) && { vendor: clean(body.vendor) }),
  }
  const sales = [sale, ...(await store.get(apiId))].slice(0, KEEP)
  await store.put(apiId, sales)
  return { sale }
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
  })

// Answers any /api request; returns a Response
export async function handleApi(request, store) {
  const url = new URL(request.url)
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' },
    })
  }
  const m = url.pathname.match(/^\/api\/cards\/([\w.-]+)\/sales\/?$/)
  if (!m) return json({ error: 'Not found. Try GET /api/cards/sv8pt5-161/sales' }, 404)
  const apiId = m[1]
  if (!knownCard(apiId)) return json({ error: `Unknown card ${apiId}` }, 404)

  if (request.method === 'GET') {
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit')) || 5))
    return json(await recentSales(store, apiId, limit))
  }
  if (request.method === 'POST') {
    let body
    try {
      body = await request.json()
    } catch {
      return json({ error: 'Send a JSON body' }, 400)
    }
    const result = await recordSale(store, apiId, body)
    return json(result, result.error ? 400 : 201)
  }
  return json({ error: 'Use GET or POST' }, 405)
}
