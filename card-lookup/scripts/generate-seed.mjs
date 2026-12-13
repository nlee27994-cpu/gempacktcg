// Builds the demo vendors and their inventory (src/data/seed.json). The server loads this the first
// time it starts with empty storage. Seeded, so the output is the same every run. Run: npm run seed
import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)
const cards = JSON.parse(readFileSync(new URL('src/data/cards.json', root))).cards

// Small seeded random number generator (mulberry32)
let seed = 20261213
const rand = () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (list) => list[Math.floor(rand() * list.length)]
const round = (n) => Math.round(n * 100) / 100

const VENDORS = [
  { slug: 'pallettown', email: 'hello@pallettown.example', website: '', name: 'PalletTown Collectibles', city: 'Austin, TX', since: 2019, carry: 0.55, markup: [0.98, 1.08],
    about: 'Singles specialist. Every card is sleeved and photographed front and back.' },
  { slug: 'stadium-cards', email: 'hello@stadiumcards.example', website: '', name: 'Stadium Cards', city: 'Columbus, OH', since: 2016, carry: 0.45, markup: [0.95, 1.05],
    about: 'Game store with weekly league nights and a deep binder of modern singles.' },
  { slug: 'kanto-card-co', email: 'hello@kantocardco.example', website: '', name: 'Kanto Card Co.', city: 'San Jose, CA', since: 2021, carry: 0.5, markup: [1.0, 1.12],
    about: 'Chase cards and Special Illustration Rares, graded and raw.' },
  { slug: 'route-one-games', email: 'hello@routeonegames.example', website: '', name: 'Route One Games', city: 'Raleigh, NC', since: 2018, carry: 0.35, markup: [0.92, 1.03],
    about: 'Bulk to binder: low prices on commons, uncommons and playables.' },
  { slug: 'holo-haven', email: 'hello@holohaven.example', website: '', name: 'Holo Haven', city: 'Portland, OR', since: 2022, carry: 0.3, markup: [1.02, 1.15],
    about: 'Pack-fresh holos pulled at our own events, shipped in top-loaders.' },
]

// Condition mix and value vs Near Mint (same rule the shop uses)
const CONDITIONS = [
  ['Near Mint', 1, 0.62],
  ['Lightly Played', 0.85, 0.28],
  ['Moderately Played', 0.65, 0.1],
]
const condition = () => {
  let r = rand()
  for (const c of CONDITIONS) if ((r -= c[2]) < 0) return c
  return CONDITIONS[0]
}

const listings = []
for (const vendor of VENDORS) {
  for (const card of cards) {
    // Big chase cards are harder to stock
    const odds = vendor.carry * (card.marketPrice > 200 ? 0.5 : 1)
    if (rand() > odds) continue
    const [cond, factor] = condition()
    const [lo, hi] = vendor.markup
    const price = Math.max(0.25, round(card.marketPrice * factor * (lo + rand() * (hi - lo))))
    listings.push({
      id: `l-${vendor.slug}-${card.id}`,
      vendor: vendor.slug,
      notes: '',
      cardId: card.id,
      condition: cond,
      price,
      qty: card.marketPrice > 100 ? 1 : 1 + Math.floor(rand() * 4),
      listedAt: new Date(Date.UTC(2026, 9, 1 + Math.floor(rand() * 60))).toISOString().slice(0, 10),
    })
  }
}

const vendors = VENDORS.map(({ carry, markup, ...v }) => v)
writeFileSync(new URL('src/data/seed.json', root), JSON.stringify({ vendors, listings }, null, 2) + '\n')
console.log(`Wrote ${vendors.length} vendors and ${listings.length} listings to src/data/seed.json`)
