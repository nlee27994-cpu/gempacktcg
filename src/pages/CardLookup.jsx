import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RarityBadge from '../components/RarityBadge'
import { useVendor } from '../context/VendorContext'
import { SETS, cards } from '../lib/cardDb'
import { formatPrice } from '../lib/format'

const SORTS = {
  name: ['Name', (a, b) => a.card.name.localeCompare(b.card.name)],
  low: ['Lowest price', (a, b) => (a.from ?? Infinity) - (b.from ?? Infinity)],
  vendors: ['Most vendors', (a, b) => b.vendors - a.vendors],
  market: ['Market value', (a, b) => b.card.marketPrice - a.card.marketPrice],
}

// The card database: search every card and see which vendors have it in stock
export default function CardLookup() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const set = params.get('set') ?? ''
  const sort = SORTS[params.get('sort')] ? params.get('sort') : 'name'
  const inStock = params.get('stock') === '1'
  const { listingsFor } = useVendor()

  const update = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const rows = useMemo(() => {
    const byCard = new Map()
    for (const l of cards.flatMap((c) => listingsFor(c.apiId))) {
      if (!l.available) continue
      const entry = byCard.get(l.apiId) ?? { sellers: new Set(), copies: 0, from: undefined }
      entry.sellers.add(l.vendorName)
      entry.copies += l.available
      entry.from = Math.min(entry.from ?? Infinity, l.price)
      byCard.set(l.apiId, entry)
    }
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return cards
      .map((card) => {
        const e = byCard.get(card.apiId)
        return { card, vendors: e?.sellers.size ?? 0, copies: e?.copies ?? 0, from: e?.from }
      })
      .filter(({ card, vendors }) => {
        if (set && card.set !== set) return false
        if (inStock && !vendors) return false
        const hay = `${card.name} ${card.set} ${card.number} #${card.number} ${card.officialRarity ?? ''}`.toLowerCase()
        return words.every((w) => hay.includes(w))
      })
      .sort(SORTS[sort][1])
  }, [listingsFor, q, set, sort, inStock])

  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Card Lookup</h1>
          <p className="mt-1 max-w-2xl text-slate-400">
            Search {cards.length} cards and see which vendors have each one, their price and condition, a 3D scan of the actual
            copy, and the card's last 5 sales.
          </p>
        </div>
        <Link to="/vendors/portal" className="btn-ghost">Are you a vendor? List your cards →</Link>
      </div>

      <div className="panel mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_200px_180px_auto] sm:items-end">
        <label>
          <span className="label">Search</span>
          <input className="input" type="search" placeholder="Name, set or number, e.g. Umbreon 161" value={q} onChange={(e) => update('q', e.target.value)} autoFocus />
        </label>
        <label>
          <span className="label">Set</span>
          <select className="input" value={set} onChange={(e) => update('set', e.target.value)}>
            <option value="">All sets</option>
            {SETS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Sort</span>
          <select className="input" value={sort} onChange={(e) => update('sort', e.target.value)}>
            {Object.entries(SORTS).map(([k, [label]]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-300">
          <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={inStock} onChange={(e) => update('stock', e.target.checked ? '1' : '')} />
          In stock only
        </label>
      </div>

      <p className="mt-4 text-sm text-slate-400">{rows.length === 1 ? '1 card' : `${rows.length} cards`}</p>

      {rows.length === 0 ? (
        <div className="panel mt-4 p-10 text-center text-slate-400">No cards match. Try a shorter search.</div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {rows.map(({ card, vendors, copies, from }) => (
            <li key={card.apiId}>
              <Link to={`/cards/${card.apiId}`} className="group panel flex h-full flex-col p-3 transition hover:-translate-y-1 hover:border-slate-400/50">
                <div className="aspect-[5/7] overflow-hidden rounded-lg bg-navy-800">
                  <img src={card.image} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                </div>
                <div className="mt-3 flex flex-1 flex-col gap-1">
                  <RarityBadge rarity={card.rarity} />
                  <h2 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">{card.name}</h2>
                  <p className="truncate text-xs text-slate-400">{card.set} · #{card.number}</p>
                  <div className="mt-auto pt-2 text-xs">
                    {vendors ? (
                      <>
                        <p className="font-display text-base font-bold text-white">from {formatPrice(from)}</p>
                        <p className="text-emerald-300">
                          {vendors} seller{vendors === 1 ? '' : 's'} · {copies} cop{copies === 1 ? 'y' : 'ies'}
                        </p>
                      </>
                    ) : (
                      <p className="text-slate-500">No sellers right now</p>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
