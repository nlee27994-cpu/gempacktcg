// The Card Lookup API. Runs in the Cloudflare Worker (worker/index.js) and in the Vite dev server
// (vite.config.js), so it only uses web-standard APIs (fetch Request/Response, WebCrypto).
//
// Storage is a key-value store with the Cloudflare KV interface: get(key, 'json'), put(key, value, opts), delete(key).
//   db:vendors               vendor profiles (array)
//   db:listings              every listing (array)
//   db:recent-sales          the newest reported sales across all cards, for moderation
//   auth:<slug>              { email, salt, hash, version } for vendors who can sign in
//   email:<email>            -> vendor slug
//   session:<token>          -> "<slug>:<version>" (30 days; a password change bumps the version, ending old sessions)
//   reset:<token>, verify:<token>   one-time links sent by email
//   scan:<listingId>:<side>  photo of the card (JPEG data URL)
//   sales:<cardId>           sales reported by vendors, newest first
//   rate:<what>:<who>        counters for rate limits
//
// Settings (Worker variables and secrets, all optional):
//   RESEND_API_KEY, MAIL_FROM   send password-reset and verification emails through Resend (resend.com)
//   ADMIN_KEY                   turns on the admin page (/admin) for removing stores and sales
//   DEV_MAIL                    dev server only: print emails to the terminal instead of sending them
//
// Fine for a few hundred vendors. Past that, move listings to a database such as Cloudflare D1.
import cardData from '../src/data/cards.json'
import seed from '../src/data/seed.json'

export const CONDITIONS = { 'Near Mint': 1, 'Lightly Played': 0.85, 'Moderately Played': 0.65, 'Heavily Played': 0.45, Damaged: 0.3 }
const SIDES = ['front', 'back']
const SESSION_TTL = 60 * 60 * 24 * 30
const MAX_SCAN_CHARS = 1_500_000 // ~1.1 MB JPEG
const DAY = 86_400_000
// A reported sale must be within this range of the card's market price for its condition
const SALE_RANGE = [0.25, 4]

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
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/
const contactEmail = (v) => {
  const s = text(v, 120, 'Contact email').toLowerCase()
  check(!s || EMAIL.test(s), 'Enter a valid contact email')
  return s
}
const password = (v) => {
  const s = typeof v === 'string' ? v : ''
  check(s.length >= 8 && s.length <= 200, 'Password must be at least 8 characters')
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

async function hashPassword(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256)
  return hex(bits)
}
// Compares without stopping at the first difference
const sameText = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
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
        await putJson('db:vendors', seed.vendors.map((v) => ({ ...v, demo: true, verified: true })))
        await putJson('db:listings', seed.listings.map((l) => ({ ...l, scans: {} })))
      }
      this.seeded = true
    },
  }
}

// Allows `max` actions per `seconds` for one key. KV is eventually consistent, so this is approximate,
// which is enough to stop password guessing and floods.
async function rateLimit(store, key, max, seconds, message) {
  const k = `rate:${key}`
  const hit = await store.kv.get(k, 'json')
  const now = Date.now()
  const fresh = hit && hit.until > now ? hit : { count: 0, until: now + seconds * 1000 }
  check(fresh.count < max, message ?? 'Too many tries. Please wait a few minutes and try again.', 429)
  await store.putJson(k, { ...fresh, count: fresh.count + 1 }, { expirationTtl: Math.max(60, Math.ceil((fresh.until - now) / 1000)) })
}
const clientIp = (req) => req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'

// ---------- email ----------

const mailReady = (env) => Boolean((env.RESEND_API_KEY && env.MAIL_FROM) || env.DEV_MAIL)

async function sendMail(env, { to, subject, text: body }) {
  if (env.DEV_MAIL) {
    console.log(`\n--- email to ${to} ---\nSubject: ${subject}\n\n${body}\n--- end ---\n`)
    return
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text: body }),
  })
  if (!res.ok) {
    console.error('Email failed', res.status, await res.text())
    throw new HttpError(502, 'We could not send the email. Try again in a few minutes.')
  }
}

async function sendVerification(store, env, origin, vendor, email) {
  const token = randomHex(24)
  await store.kv.put(`verify:${token}`, vendor.slug, { expirationTtl: 7 * 24 * 3600 })
  await sendMail(env, {
    to: email,
    subject: 'Confirm your email for Card Lookup',
    text: `Hi ${vendor.name},\n\nConfirm your email to make your store public on Card Lookup:\n${origin}/verify?token=${token}\n\nThe link works for 7 days. If you didn't sign up, ignore this email.`,
  })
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

const publicVendor = ({ slug, name, city, about, website, email, since, demo, verified }) => ({
  slug,
  name,
  city,
  about,
  website,
  email,
  since,
  demo: Boolean(demo),
  verified: verified !== false,
})
// Stores whose owner hasn't confirmed their email stay hidden from buyers
const isPublic = (v) => v && v.verified !== false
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

// Deletes a store and everything in it
async function removeVendor(store, slug) {
  const all = await store.listings()
  for (const l of all.filter((x) => x.vendor === slug)) for (const s of SIDES) await store.kv.delete(`scan:${l.id}:${s}`)
  await store.saveListings(all.filter((l) => l.vendor !== slug))
  await store.saveVendors((await store.vendors()).filter((v) => v.slug !== slug))
  const auth = await store.kv.get(`auth:${slug}`, 'json')
  if (auth) await store.kv.delete(`email:${auth.email}`)
  await store.kv.delete(`auth:${slug}`)
}

async function removeSale(store, cardId, saleId) {
  const history = (await store.kv.get(`sales:${cardId}`, 'json')) ?? []
  await store.putJson(`sales:${cardId}`, history.filter((s) => s.id !== saleId))
  const recent = (await store.kv.get('db:recent-sales', 'json')) ?? []
  await store.putJson('db:recent-sales', recent.filter((s) => s.id !== saleId))
}

// ---------- sessions ----------

async function signedIn(store, request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\w{20,})$/)?.[1]
  const value = token && (await store.kv.get(`session:${token}`))
  if (!value) throw new HttpError(401, 'Sign in to your vendor account')
  const [slug, version = '0'] = value.split(':')
  const auth = await store.kv.get(`auth:${slug}`, 'json')
  if (!auth || String(auth.version ?? 0) !== version) {
    await store.kv.delete(`session:${token}`)
    throw new HttpError(401, 'Your session ended. Please sign in again.')
  }
  const vendor = (await store.vendors()).find((v) => v.slug === slug)
  if (!vendor) throw new HttpError(401, 'This store no longer exists')
  return { vendor, token, auth }
}

async function startSession(store, slug, version = 0) {
  const token = randomHex(24)
  await store.kv.put(`session:${token}`, `${slug}:${version}`, { expirationTtl: SESSION_TTL })
  return token
}

function requireAdmin(env, request) {
  check(env.ADMIN_KEY, 'The admin page is turned off. Set the ADMIN_KEY secret to turn it on.', 404)
  check(sameText(request.headers.get('x-admin-key') ?? '', env.ADMIN_KEY), 'Wrong admin key', 401)
}

// ---------- routes ----------
// Each handler gets ({ store, req, params, url, body, env, origin })

const routes = [
  // ----- public -----
  ['GET', /^\/api\/config$/, async ({ env }) => json({ email: mailReady(env), admin: Boolean(env.ADMIN_KEY) })],

  ['GET', /^\/api\/summary$/, async ({ store }) => {
    // Per card: number of sellers, copies in stock and lowest price
    const visible = new Set((await store.vendors()).filter(isPublic).map((v) => v.slug))
    const out = {}
    for (const l of await store.listings()) {
      if (l.qty <= 0 || !visible.has(l.vendor)) continue
      const e = (out[l.cardId] ??= { sellers: [], copies: 0, from: l.price })
      if (!e.sellers.includes(l.vendor)) e.sellers.push(l.vendor)
      e.copies += l.qty
      e.from = Math.min(e.from, l.price)
    }
    for (const e of Object.values(out)) e.sellers = e.sellers.length
    return json(out)
  }],

  ['GET', /^\/api\/cards\/([\w.-]+)\/listings$/, async ({ store, params: [cardId] }) => {
    check(cards.has(cardId), `Unknown card ${cardId}`, 404)
    const vendors = new Map((await store.vendors()).filter(isPublic).map((v) => [v.slug, v]))
    const listings = (await store.listings())
      .filter((l) => l.cardId === cardId && l.qty > 0 && vendors.has(l.vendor))
      .map((l) => publicListing(l, vendors.get(l.vendor)))
      .sort((a, b) => a.price - b.price)
    return json({ card: cards.get(cardId), listings })
  }],

  ['GET', /^\/api\/cards\/([\w.-]+)\/sales$/, async ({ store, params: [cardId], url }) => {
    check(cards.has(cardId), `Unknown card ${cardId}`, 404)
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit')) || 5))
    const real = ((await store.kv.get(`sales:${cardId}`, 'json')) ?? []).slice(0, limit)
    const oldest = real.length ? Date.parse(real[real.length - 1].soldAt) : Date.now()
    const card = cards.get(cardId)
    return json({ cardId, name: card.name, marketPrice: card.marketPrice, reported: real.length, sales: [...real, ...sampleSales(cardId, limit - real.length, oldest)] })
  }],

  ['GET', /^\/api\/vendors$/, async ({ store }) => {
    const listings = await store.listings()
    const vendors = (await store.vendors()).filter(isPublic).map((v) => ({ ...publicVendor(v), stats: stats(listings.filter((l) => l.vendor === v.slug)) }))
    return json(vendors)
  }],

  ['GET', /^\/api\/vendors\/([\w-]+)$/, async ({ store, params: [slug] }) => {
    const vendor = (await store.vendors()).find((v) => v.slug === slug)
    check(isPublic(vendor), 'No vendor with that address', 404)
    const mine = (await store.listings()).filter((l) => l.vendor === slug)
    return json({ vendor: publicVendor(vendor), stats: stats(mine), listings: mine.filter((l) => l.qty > 0).map((l) => publicListing(l, vendor)) })
  }],

  ['GET', /^\/api\/scans\/([\w.-]+)\/(front|back)$/, async ({ store, params: [id, side] }) => {
    const dataUrl = await store.kv.get(`scan:${id}:${side}`)
    if (!dataUrl) return new Response('Not found', { status: 404 })
    const [, type, b64] = dataUrl.match(/^data:(image\/[\w+]+);base64,(.+)$/) ?? []
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    // URLs carry ?v=<upload time>, so a new upload gets a new address and this can be cached for long
    return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' } })
  }],

  // ----- vendor accounts -----
  ['POST', /^\/api\/auth\/signup$/, async ({ store, req, body, env, origin }) => {
    await rateLimit(store, `signup:${clientIp(req)}`, 5, 3600, 'Too many new stores from your network. Try again in an hour.')
    const name = text(body.name, 40, 'Store name', true)
    check(name.length >= 3, 'Store name needs at least 3 characters')
    const email = text(body.email, 120, 'Email', true).toLowerCase()
    check(EMAIL.test(email), 'Enter a valid email')
    const pw = password(body.password)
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
      // With email set up, a store goes public once its owner confirms their address
      verified: !mailReady(env),
    }
    // Everything is checked; now save
    const salt = randomHex(16)
    await store.putJson(`auth:${slug}`, { email, salt, hash: await hashPassword(pw, salt), version: 0 })
    await store.kv.put(`email:${email}`, slug)
    await store.saveVendors([...vendors, vendor])
    if (!vendor.verified) await sendVerification(store, env, origin, vendor, email).catch(() => {})
    return json({ token: await startSession(store, slug), vendor: { ...publicVendor(vendor), loginEmail: email } }, 201)
  }],

  ['POST', /^\/api\/auth\/login$/, async ({ store, req, body }) => {
    const email = text(body.email, 120, 'Email', true).toLowerCase()
    await rateLimit(store, `login-ip:${clientIp(req)}`, 30, 900)
    await rateLimit(store, `login:${email}`, 10, 900, 'Too many sign-in attempts for this account. Wait 15 minutes, or reset your password.')
    const slug = await store.kv.get(`email:${email}`)
    const auth = slug && (await store.kv.get(`auth:${slug}`, 'json'))
    const ok = auth && sameText(await hashPassword(String(body.password ?? ''), auth.salt), auth.hash)
    check(ok, 'Wrong email or password', 401)
    const vendor = (await store.vendors()).find((v) => v.slug === slug)
    return json({ token: await startSession(store, slug, auth.version ?? 0), vendor: { ...publicVendor(vendor), loginEmail: email } })
  }],

  ['POST', /^\/api\/auth\/logout$/, async ({ store, req }) => {
    const { token } = await signedIn(store, req)
    await store.kv.delete(`session:${token}`)
    return json({ ok: true })
  }],

  // Always answers the same, so it can't be used to find out who has an account
  ['POST', /^\/api\/auth\/forgot$/, async ({ store, req, body, env, origin }) => {
    check(mailReady(env), 'Password reset by email is not set up on this site yet. Contact the site owner.', 501)
    const email = text(body.email, 120, 'Email', true).toLowerCase()
    await rateLimit(store, `forgot-ip:${clientIp(req)}`, 10, 3600)
    await rateLimit(store, `forgot:${email}`, 3, 3600, 'We already sent a few reset emails. Check your inbox and spam folder.')
    const slug = await store.kv.get(`email:${email}`)
    if (slug) {
      const token = randomHex(24)
      await store.kv.put(`reset:${token}`, slug, { expirationTtl: 3600 })
      await sendMail(env, {
        to: email,
        subject: 'Reset your Card Lookup password',
        text: `Someone asked to reset the password for your Card Lookup store.\n\nChoose a new password here (the link works for 1 hour):\n${origin}/reset?token=${token}\n\nIf it wasn't you, ignore this email. Your password stays the same.`,
      })
    }
    return json({ ok: true })
  }],

  ['POST', /^\/api\/auth\/reset$/, async ({ store, body }) => {
    const token = String(body.token ?? '')
    const pw = password(body.password)
    const slug = /^\w{20,}$/.test(token) && (await store.kv.get(`reset:${token}`))
    check(slug, 'This reset link has expired or was already used. Ask for a new one.', 400)
    const auth = await store.kv.get(`auth:${slug}`, 'json')
    check(auth, 'This store no longer exists', 404)
    const salt = randomHex(16)
    const version = (auth.version ?? 0) + 1
    await store.putJson(`auth:${slug}`, { ...auth, salt, hash: await hashPassword(pw, salt), version })
    await store.kv.delete(`reset:${token}`)
    await store.kv.delete(`rate:login:${auth.email}`) // a reset ends any sign-in lockout
    // The reset link proved they own the email
    const vendors = await store.vendors()
    await store.saveVendors(vendors.map((v) => (v.slug === slug ? { ...v, verified: true } : v)))
    const vendor = vendors.find((v) => v.slug === slug)
    return json({ token: await startSession(store, slug, version), vendor: { ...publicVendor({ ...vendor, verified: true }), loginEmail: auth.email } })
  }],

  ['POST', /^\/api\/auth\/verify$/, async ({ store, body }) => {
    const token = String(body.token ?? '')
    const slug = /^\w{20,}$/.test(token) && (await store.kv.get(`verify:${token}`))
    check(slug, 'This link has expired or was already used. Sign in and send a new one.', 400)
    await store.saveVendors((await store.vendors()).map((v) => (v.slug === slug ? { ...v, verified: true } : v)))
    await store.kv.delete(`verify:${token}`)
    return json({ ok: true })
  }],

  // ----- the signed-in vendor -----
  ['GET', /^\/api\/me$/, async ({ store, req }) => {
    const { vendor, auth } = await signedIn(store, req)
    return json({ ...publicVendor(vendor), loginEmail: auth.email })
  }],

  ['PUT', /^\/api\/me$/, async ({ store, req, body }) => {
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

  ['DELETE', /^\/api\/me$/, async ({ store, req }) => {
    const { vendor, token } = await signedIn(store, req)
    await removeVendor(store, vendor.slug)
    await store.kv.delete(`session:${token}`)
    return json({ ok: true })
  }],

  // Change password: signs out every other device
  ['PUT', /^\/api\/me\/password$/, async ({ store, req, body }) => {
    const { vendor, auth, token } = await signedIn(store, req)
    await rateLimit(store, `login:${auth.email}`, 10, 900)
    check(sameText(await hashPassword(String(body.current ?? ''), auth.salt), auth.hash), 'Your current password is wrong', 401)
    const pw = password(body.password)
    const salt = randomHex(16)
    const version = (auth.version ?? 0) + 1
    await store.putJson(`auth:${vendor.slug}`, { ...auth, salt, hash: await hashPassword(pw, salt), version })
    await store.kv.delete(`session:${token}`)
    return json({ token: await startSession(store, vendor.slug, version) })
  }],

  ['POST', /^\/api\/me\/resend-verification$/, async ({ store, req, env, origin }) => {
    const { vendor, auth } = await signedIn(store, req)
    check(vendor.verified === false, 'Your email is already confirmed')
    check(mailReady(env), 'Email is not set up on this site', 501)
    await rateLimit(store, `verify:${vendor.slug}`, 3, 3600, 'We already sent a few emails. Check your inbox and spam folder.')
    await sendVerification(store, env, origin, vendor, auth.email)
    return json({ ok: true })
  }],

  ['GET', /^\/api\/me\/listings$/, async ({ store, req }) => {
    const { vendor } = await signedIn(store, req)
    return json((await store.listings()).filter((l) => l.vendor === vendor.slug).map((l) => publicListing(l, vendor)))
  }],

  ['POST', /^\/api\/me\/listings$/, async ({ store, req, body }) => {
    const { vendor } = await signedIn(store, req)
    await rateLimit(store, `list:${vendor.slug}`, 200, 3600, 'That is a lot of listings in one hour. Please wait a bit.')
    const listing = { id: `l-${Date.now().toString(36)}${randomHex(3)}`, vendor: vendor.slug, ...readListing(body), scans: {}, listedAt: new Date().toISOString().slice(0, 10) }
    check(listing.qty >= 1, 'List at least 1 copy')
    await store.saveListings([listing, ...(await store.listings())])
    return json(publicListing(listing, vendor), 201)
  }],

  ['PUT', /^\/api\/me\/listings\/([\w.-]+)$/, async ({ store, req, params: [id], body }) => {
    const { vendor } = await signedIn(store, req)
    const all = await store.listings()
    const current = all.find((l) => l.id === id && l.vendor === vendor.slug)
    check(current, 'Listing not found', 404)
    const next = { ...current, ...readListing(body, current) }
    await store.saveListings(all.map((l) => (l.id === id ? next : l)))
    return json(publicListing(next, vendor))
  }],

  ['DELETE', /^\/api\/me\/listings\/([\w.-]+)$/, async ({ store, req, params: [id] }) => {
    const { vendor } = await signedIn(store, req)
    const all = await store.listings()
    check(all.some((l) => l.id === id && l.vendor === vendor.slug), 'Listing not found', 404)
    for (const s of SIDES) await store.kv.delete(`scan:${id}:${s}`)
    await store.saveListings(all.filter((l) => l.id !== id))
    return json({ ok: true })
  }],

  // Upload ({ image: 'data:image/jpeg;base64,...' }) or remove ({ image: null }) a scan
  ['PUT', /^\/api\/me\/listings\/([\w.-]+)\/scans\/(front|back)$/, async ({ store, req, params: [id, side], body }) => {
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
  ['POST', /^\/api\/me\/listings\/([\w.-]+)\/sold$/, async ({ store, req, params: [id], body }) => {
    const { vendor } = await signedIn(store, req)
    check(vendor.verified !== false, 'Confirm your email before reporting sales')
    const all = await store.listings()
    const current = all.find((l) => l.id === id && l.vendor === vendor.slug)
    check(current, 'Listing not found', 404)
    const qty = Number(body.qty ?? 1)
    check(Number.isInteger(qty) && qty >= 1 && qty <= current.qty, `You can mark 1 to ${current.qty} copies sold`)
    const price = money(body.price ?? current.price)
    // Keeps typos and fake sales out of the public history
    const card = cards.get(current.cardId)
    const fair = card.marketPrice * CONDITIONS[current.condition]
    const [lo, hi] = SALE_RANGE.map((x) => money(Math.max(0.1, fair * x)))
    check(price >= lo && price <= hi, `That price is far from the market price for this condition. Sales from ${formatUsd(lo)} to ${formatUsd(hi)} can be reported.`)
    await rateLimit(store, `sold:${vendor.slug}`, 100, DAY / 1000, 'That is a lot of sales for one day. Contact the site owner if this is right.')

    const soldAt = new Date().toISOString()
    const sales = Array.from({ length: qty }, (_, i) => ({ id: `s-${Date.now().toString(36)}${randomHex(3)}${i}`, price, condition: current.condition, soldAt, vendor: vendor.name, vendorSlug: vendor.slug }))
    const history = (await store.kv.get(`sales:${current.cardId}`, 'json')) ?? []
    await store.putJson(`sales:${current.cardId}`, [...sales, ...history].slice(0, 100))
    const recent = (await store.kv.get('db:recent-sales', 'json')) ?? []
    await store.putJson('db:recent-sales', [...sales.map((s) => ({ ...s, cardId: current.cardId })), ...recent].slice(0, 300))
    const next = { ...current, qty: current.qty - qty }
    await store.saveListings(all.map((l) => (l.id === id ? next : l)))
    return json(publicListing(next, vendor))
  }],

  // ----- site admin (needs the ADMIN_KEY secret) -----
  ['GET', /^\/api\/admin\/overview$/, async ({ store, req, env }) => {
    requireAdmin(env, req)
    const listings = await store.listings()
    const vendors = await store.vendors()
    const withLogin = await Promise.all(vendors.map(async (v) => ({ ...publicVendor(v), loginEmail: (await store.kv.get(`auth:${v.slug}`, 'json'))?.email ?? null, stats: stats(listings.filter((l) => l.vendor === v.slug)) })))
    return json({ vendors: withLogin, sales: (await store.kv.get('db:recent-sales', 'json')) ?? [] })
  }],

  ['DELETE', /^\/api\/admin\/vendors\/([\w-]+)$/, async ({ store, req, env, params: [slug] }) => {
    requireAdmin(env, req)
    check((await store.vendors()).some((v) => v.slug === slug), 'No such store', 404)
    await removeVendor(store, slug)
    return json({ ok: true })
  }],

  ['DELETE', /^\/api\/admin\/sales\/([\w.-]+)\/([\w.-]+)$/, async ({ store, req, env, params: [cardId, saleId] }) => {
    requireAdmin(env, req)
    await removeSale(store, cardId, saleId)
    return json({ ok: true })
  }],
]

const formatUsd = (n) => `$${n.toFixed(2)}`

export async function handleApi(request, kv, env = {}) {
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
      return await handler({ store, req: request, params: m.slice(1), url, body, env, origin: url.origin })
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message)
      console.error(e)
      return fail(500, 'Something went wrong on the server')
    }
  }
  const known = routes.some(([, pattern]) => pattern.test(url.pathname))
  return known ? fail(405, 'Method not allowed') : fail(404, 'No such API address')
}
