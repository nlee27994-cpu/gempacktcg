// The Card Lookup API. Runs in the Cloudflare Worker (worker/index.js) and in the Vite dev server
// (vite.config.js), so it only uses web-standard APIs (fetch Request/Response, WebCrypto).
//
// Storage is a key-value store with the Cloudflare KV interface: get(key, 'json'), put(key, value, opts), delete(key).
//   db:vendors            public vendor profiles (array)
//   db:listings           every listing (array)
//   auth:<slug>           { email, salt, hash } for vendors who can sign in
//   email:<email>         -> vendor slug
//   session:<token>       -> vendor slug (expires after 30 days)
//   scan:<listingId>:<side>  photo of the card (JPEG data URL)
//   sales:<cardId>        sales reported by vendors, newest first
//
// Fine for a few hundred vendors. Past that, move listings to a database such as Cloudflare D1.
import cardData from '../src/data/cards.json'
import seed from '../src/data/seed.json'

export const CONDITIONS = { 'Near Mint': 1, 'Lightly Played': 0.85, 'Moderately Played': 0.65, 'Heavily Played': 0.45, Damaged: 0.3 }
const SIDES = ['front', 'back']
const SESSION_TTL = 60 * 60 * 24 * 30
const MAX_SCAN_CHARS = 1_500_000 // ~1.1 MB JPEG
const DAY = 86_400_000

const cards = new Map(cardData.cards.map((c) => [c.id, c]))

// ---------- helpers ----------

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })
const fail = (status, error) => json({ error }, status)

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
const check = (ok, message, status = 400) => {
  if (!ok) throw new HttpError(status, message)
}

const text = (v, max, field, required = false) => {
  const s = typeof v === 'string' ? v.trim() : ''
  check(!required || s, `${field} is required`)
  check(s.length <= max, `${field} must be ${max} characters or fewer`)
  return s
}
// Only http(s) links, so a vendor's website can't run script in buyers' browsers
const website = (v) => {
  const s = text(v, 200, 'Website')
  if (!s) return ''
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`
  let ok = false
  try {
    ok = ['http:', 'https:'].includes(new URL(url).protocol)
  } catch {}
  check(ok, 'Enter a valid website address')
  return url
}
const contactEmail = (v) => {
  const s = text(v, 120, 'Contact email').toLowerCase()
  check(!s || /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s), 'Enter a valid contact email')
  return s
}
const money = (v) => Math.round(Number(v) * 100) / 100

export const slugify = (name) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'store'

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)))

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256)
  return hex(bits)
}
// Compares without stopping at the first difference
const sameText = (a, b) => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// ---------- storage ----------

// A stand-in for Cloudflare KV, kept in memory (dev server, or a Worker with no KV bound)
export function memoryKV() {
  const map = new Map()
  return {
    get: async (key, type) => {
      const hit = map.get(key)
      if (!hit || (hit.expires && hit.expires < Date.now())) return null
      return type === 'json' ? JSON.parse(hit.value) : hit.value
    },
    put: async (key, value, opts = {}) => void map.set(key, { value, expires: opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : 0 }),
    delete: async (key) => void map.delete(key),
  }
}

function db(kv) {
  const putJson = (key, value, opts) => kv.put(key, JSON.stringify(value), opts)
  return {
    kv,
    putJson,
    async vendors() {
      await this.ensureSeeded()
      return (await kv.get('db:vendors', 'json')) ?? []
    },
    async listings() {
      await this.ensureSeeded()
      return (await kv.get('db:listings', 'json')) ?? []
    },
    saveVendors: (v) => putJson('db:vendors', v),
    saveListings: (l) => putJson('db:listings', l),
    // First run with empty storage: load the demo vendors (they have no password, so nobody can sign in as them)
    async ensureSeeded() {
      if (this.seeded) return
      if (!(await kv.get('db:vendors'))) {
        await putJson('db:vendors', seed.vendors.map((v) => ({ ...v, demo: true })))
        await putJson('db:listings', seed.listings.map((l) => ({ ...l, scans: {} })))
      }
      this.seeded = true
    },
  }
}

// ---------- sales ----------

function seeded(str) {
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

// Made-up sales near the market price, used only to fill the list until a card has enough real ones.
// Each is marked sample: true. Stable for a card within a day.
export function sampleSales(cardId, count, before) {
  const card = cards.get(cardId)
  if (!card || count <= 0) return []
  const day = Math.floor(Date.now() / DAY) * DAY
  const rand = seeded(`${cardId}:${day}`)
  let at = Math.min(before, day)
  return Array.from({ length: count }, (_, i) => {
    at -= (0.4 + rand() * 4) * DAY
    const r = rand()
    const condition = r < 0.65 ? 'Near Mint' : r < 0.9 ? 'Lightly Played' : 'Moderately Played'
    const price = Math.max(0.1, money(card.marketPrice * CONDITIONS[condition] * (0.88 + rand() * 0.24)))
    return { id: `sample-${cardId}-${i}`, price, condition, soldAt: new Date(at).toISOString(), sample: true }
  })
}

// ---------- shaping ----------

const publicVendor = ({ slug, name, city, about, website, email, since, demo }) => ({ slug, name, city, about, website, email, since, demo: Boolean(demo) })
const scanUrls = (l) => Object.fromEntries(SIDES.filter((s) => l.scans?.[s]).map((s) => [s, `/api/scans/${l.id}/${s}?v=${l.scans[s]}`]))
const publicListing = (l, vendor) => ({
  id: l.id,
  cardId: l.cardId,
  condition: l.condition,
  price: l.price,
  qty: l.qty,
  notes: l.notes,
  listedAt: l.listedAt,
  scans: scanUrls(l),
  vendor: vendor ? { slug: vendor.slug, name: vendor.name, city: vendor.city, email: vendor.email, website: vendor.website } : { slug: l.vendor },
})

function stats(listings) {
  const live = listings.filter((l) => l.qty > 0)
  return {
    cards: new Set(live.map((l) => l.cardId)).size,
    copies: live.reduce((s, l) => s + l.qty, 0),
    value: money(live.reduce((s, l) => s + l.price * l.qty, 0)),
  }
}

function readListing(body, existing = {}) {
  const cardId = body.cardId ?? existing.cardId
  check(cards.has(cardId), 'Pick a card from the database')
  const condition = body.condition ?? existing.condition
  check(condition in CONDITIONS, `condition must be one of: ${Object.keys(CONDITIONS).join(', ')}`)
  const price = money(body.price ?? existing.price)
  check(price >= 0.1 && price < 1_000_000, 'Price must be at least $0.10')
  const qty = Number(body.qty ?? existing.qty)
  check(Number.isInteger(qty) && qty >= 0 && qty <= 999, 'Quantity must be a whole number from 0 to 999')
  return { cardId, condition, price, qty, notes: text(body.notes ?? existing.notes ?? '', 280, 'Notes') }
}

// ---------- routes ----------

async function signedIn(store, request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\w{20,})$/)?.[1]
  const slug = token && (await store.kv.get(`session:${token}`))
  if (!slug) throw new HttpError(401, 'Sign in to your vendor account')
  const vendor = (await store.vendors()).find((v) => v.slug === slug)
  if (!vendor) throw new HttpError(401, 'This store no longer exists')
  return { vendor, token }
}

async function startSession(store, slug) {
  const token = randomHex(24)
  await store.kv.put(`session:${token}`, slug, { expirationTtl: SESSION_TTL })
  return token
}

const routes = [
  // ----- public -----
  ['GET', /^\/api\/summary$/, async (store) => {
    // Per card: number of sellers, copies in stock and lowest price
    const out = {}
    for (const l of await store.listings()) {
      if (l.qty <= 0) continue
      const e = (out[l.cardId] ??= { sellers: [], copies: 0, from: l.price })
      if (!e.sellers.includes(l.vendor)) e.sellers.push(l.vendor)
      e.copies += l.qty
      e.from = Math.min(e.from, l.price)
    }
    for (const e of Object.values(out)) e.sellers = e.sellers.length
    return json(out)
  }],

  ['GET', /^\/api\/cards\/([\w.-]+)\/listings$/, async (store, req, [cardId]) => {
    check(cards.has(cardId), `Unknown card ${cardId}`, 404)
    const vendors = new Map((await store.vendors()).map((v) => [v.slug, v]))
    const listings = (await store.listings())
      .filter((l) => l.cardId === cardId && l.qty > 0)
      .map((l) => publicListing(l, vendors.get(l.vendor)))
      .sort((a, b) => a.price - b.price)
    return json({ card: cards.get(cardId), listings })
  }],

  ['GET', /^\/api\/cards\/([\w.-]+)\/sales$/, async (store, req, [cardId], url) => {
    check(cards.has(cardId), `Unknown card ${cardId}`, 404)
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit')) || 5))
    const real = ((await store.kv.get(`sales:${cardId}`, 'json')) ?? []).slice(0, limit)
    const oldest = real.length ? Date.parse(real[real.length - 1].soldAt) : Date.now()
    const card = cards.get(cardId)
    return json({ cardId, name: card.name, marketPrice: card.marketPrice, reported: real.length, sales: [...real, ...sampleSales(cardId, limit - real.length, oldest)] })
  }],

  ['GET', /^\/api\/vendors$/, async (store) => {
    const listings = await store.listings()
    const vendors = (await store.vendors()).map((v) => ({ ...publicVendor(v), stats: stats(listings.filter((l) => l.vendor === v.slug)) }))
    return json(vendors)
  }],

  ['GET', /^\/api\/vendors\/([\w-]+)$/, async (store, req, [slug]) => {
    const vendor = (await store.vendors()).find((v) => v.slug === slug)
    check(vendor, 'No vendor with that address', 404)
    const mine = (await store.listings()).filter((l) => l.vendor === slug)
    return json({ vendor: publicVendor(vendor), stats: stats(mine), listings: mine.filter((l) => l.qty > 0).map((l) => publicListing(l, vendor)) })
  }],

  ['GET', /^\/api\/scans\/([\w.-]+)\/(front|back)$/, async (store, req, [id, side]) => {
    const dataUrl = await store.kv.get(`scan:${id}:${side}`)
    if (!dataUrl) return new Response('Not found', { status: 404 })
    const [, type, b64] = dataUrl.match(/^data:(image\/[\w+]+);base64,(.+)$/) ?? []
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    // URLs carry ?v=<upload time>, so a new upload gets a new address and this can be cached for long
    return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' } })
  }],

  // ----- vendor accounts -----
  ['POST', /^\/api\/auth\/signup$/, async (store, req, _, url, body) => {
    const name = text(body.name, 40, 'Store name', true)
    check(name.length >= 3, 'Store name needs at least 3 characters')
    const email = text(body.email, 120, 'Email', true).toLowerCase()
    check(/^\S+@\S+\.\S+$/.test(email), 'Enter a valid email')
    const password = typeof body.password === 'string' ? body.password : ''
    check(password.length >= 8 && password.length <= 200, 'Password must be at least 8 characters')
    check(!(await store.kv.get(`email:${email}`)), 'An account already uses that email. Sign in instead.', 409)

    const vendors = await store.vendors()
    check(!vendors.some((v) => v.name.toLowerCase() === name.toLowerCase()), 'A store already uses that name', 409)
    let slug = slugify(name)
    while (vendors.some((v) => v.slug === slug)) slug = `${slugify(name).slice(0, 34)}-${randomHex(2)}`

    const vendor = {
      slug,
      name,
      email: body.showEmail === false ? '' : email,
      city: text(body.city, 60, 'City'),
      website: website(body.website),
      about: text(body.about, 300, 'About'),
      since: new Date().getFullYear(),
    }
    // Everything is checked; now save
    const salt = randomHex(16)
    await store.putJson(`auth:${slug}`, { email, salt, hash: await hashPassword(password, salt) })
    await store.kv.put(`email:${email}`, slug)
    await store.saveVendors([...vendors, vendor])
    return json({ token: await startSession(store, slug), vendor: publicVendor(vendor) }, 201)
  }],

  ['POST', /^\/api\/auth\/login$/, async (store, req, _, url, body) => {
    const email = text(body.email, 120, 'Email', true).toLowerCase()
    const slug = await store.kv.get(`email:${email}`)
    const auth = slug && (await store.kv.get(`auth:${slug}`, 'json'))
    const ok = auth && sameText(await hashPassword(String(body.password ?? ''), auth.salt), auth.hash)
    check(ok, 'Wrong email or password', 401)
    const vendor = (await store.vendors()).find((v) => v.slug === slug)
    return json({ token: await startSession(store, slug), vendor: publicVendor(vendor) })
  }],

  ['POST', /^\/api\/auth\/logout$/, async (store, req) => {
    const { token } = await signedIn(store, req)
    await store.kv.delete(`session:${token}`)
    return json({ ok: true })
  }],

  // ----- the signed-in vendor -----
  ['GET', /^\/api\/me$/, async (store, req) => {
    const { vendor } = await signedIn(store, req)
    const auth = await store.kv.get(`auth:${vendor.slug}`, 'json')
    return json({ ...publicVendor(vendor), loginEmail: auth?.email })
  }],

  ['PUT', /^\/api\/me$/, async (store, req, _, url, body) => {
    const { vendor } = await signedIn(store, req)
    const next = {
      ...vendor,
      email: body.email !== undefined ? contactEmail(body.email) : vendor.email,
      city: body.city !== undefined ? text(body.city, 60, 'City') : vendor.city,
      website: body.website !== undefined ? website(body.website) : vendor.website,
      about: body.about !== undefined ? text(body.about, 300, 'About') : vendor.about,
    }
    await store.saveVendors((await store.vendors()).map((v) => (v.slug === vendor.slug ? next : v)))
    return json(publicVendor(next))
  }],

  ['DELETE', /^\/api\/me$/, async (store, req) => {
    const { vendor, token } = await signedIn(store, req)
    const all = await store.listings()
    for (const l of all.filter((x) => x.vendor === vendor.slug)) for (const s of SIDES) await store.kv.delete(`scan:${l.id}:${s}`)
    await store.saveListings(all.filter((l) => l.vendor !== vendor.slug))
    await store.saveVendors((await store.vendors()).filter((v) => v.slug !== vendor.slug))
    const auth = await store.kv.get(`auth:${vendor.slug}`, 'json')
    if (auth) await store.kv.delete(`email:${auth.email}`)
    await store.kv.delete(`auth:${vendor.slug}`)
    await store.kv.delete(`session:${token}`)
    return json({ ok: true })
  }],

  ['GET', /^\/api\/me\/listings$/, async (store, req) => {
    const { vendor } = await signedIn(store, req)
    return json((await store.listings()).filter((l) => l.vendor === vendor.slug).map((l) => publicListing(l, vendor)))
  }],

  ['POST', /^\/api\/me\/listings$/, async (store, req, _, url, body) => {
    const { vendor } = await signedIn(store, req)
    const listing = { id: `l-${Date.now().toString(36)}${randomHex(3)}`, vendor: vendor.slug, ...readListing(body), scans: {}, listedAt: new Date().toISOString().slice(0, 10) }
    check(listing.qty >= 1, 'List at least 1 copy')
    await store.saveListings([listing, ...(await store.listings())])
    return json(publicListing(listing, vendor), 201)
  }],

  ['PUT', /^\/api\/me\/listings\/([\w.-]+)$/, async (store, req, [id], url, body) => {
    const { vendor } = await signedIn(store, req)
    const all = await store.listings()
    const current = all.find((l) => l.id === id && l.vendor === vendor.slug)
    check(current, 'Listing not found', 404)
    const next = { ...current, ...readListing(body, current) }
    await store.saveListings(all.map((l) => (l.id === id ? next : l)))
    return json(publicListing(next, vendor))
  }],

  ['DELETE', /^\/api\/me\/listings\/([\w.-]+)$/, async (store, req, [id]) => {
    const { vendor } = await signedIn(store, req)
    const all = await store.listings()
    check(all.some((l) => l.id === id && l.vendor === vendor.slug), 'Listing not found', 404)
    for (const s of SIDES) await store.kv.delete(`scan:${id}:${s}`)
    await store.saveListings(all.filter((l) => l.id !== id))
    return json({ ok: true })
  }],

  // Upload ({ image: 'data:image/jpeg;base64,...' }) or remove ({ image: null }) a scan
  ['PUT', /^\/api\/me\/listings\/([\w.-]+)\/scans\/(front|back)$/, async (store, req, [id, side], url, body) => {
    const { vendor } = await signedIn(store, req)
    const all = await store.listings()
    const current = all.find((l) => l.id === id && l.vendor === vendor.slug)
    check(current, 'Listing not found', 404)
    const scans = { ...current.scans }
    if (body.image === null) {
      await store.kv.delete(`scan:${id}:${side}`)
      delete scans[side]
    } else {
      check(typeof body.image === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image), 'Send the scan as a JPEG, PNG or WebP data URL')
      check(body.image.length <= MAX_SCAN_CHARS, 'That scan is too large (about 1 MB at most)')
      await store.kv.put(`scan:${id}:${side}`, body.image)
      scans[side] = Date.now().toString(36)
    }
    const next = { ...current, scans }
    await store.saveListings(all.map((l) => (l.id === id ? next : l)))
    return json(publicListing(next, vendor))
  }],

  // Report a sale: takes copies off the listing and adds the sale to the card's sales history
  ['POST', /^\/api\/me\/listings\/([\w.-]+)\/sold$/, async (store, req, [id], url, body) => {
    const { vendor } = await signedIn(store, req)
    const all = await store.listings()
    const current = all.find((l) => l.id === id && l.vendor === vendor.slug)
    check(current, 'Listing not found', 404)
    const qty = Number(body.qty ?? 1)
    check(Number.isInteger(qty) && qty >= 1 && qty <= current.qty, `You can mark 1 to ${current.qty} copies sold`)
    const price = money(body.price ?? current.price)
    check(price >= 0.1 && price < 1_000_000, 'Sale price must be at least $0.10')

    const soldAt = new Date().toISOString()
    const sales = Array.from({ length: qty }, (_, i) => ({ id: `s-${Date.now().toString(36)}${randomHex(3)}${i}`, price, condition: current.condition, soldAt, vendor: vendor.name }))
    const history = (await store.kv.get(`sales:${current.cardId}`, 'json')) ?? []
    await store.putJson(`sales:${current.cardId}`, [...sales, ...history].slice(0, 100))
    const next = { ...current, qty: current.qty - qty }
    await store.saveListings(all.map((l) => (l.id === id ? next : l)))
    return json(publicListing(next, vendor))
  }],
]

export async function handleApi(request, kv) {
  const url = new URL(request.url)
  const store = db(kv)
  for (const [method, pattern, handler] of routes) {
    const m = url.pathname.match(pattern)
    if (!m || request.method !== method) continue
    try {
      let body = {}
      if (method === 'POST' || method === 'PUT') {
        try {
          body = (await request.json()) ?? {}
        } catch {
          body = {}
        }
      }
      return await handler(store, request, m.slice(1), url, body)
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message)
      console.error(e)
      return fail(500, 'Something went wrong on the server')
    }
  }
  const known = routes.some(([, pattern]) => pattern.test(url.pathname))
  return known ? fail(405, 'Method not allowed') : fail(404, 'No such API address')
}
