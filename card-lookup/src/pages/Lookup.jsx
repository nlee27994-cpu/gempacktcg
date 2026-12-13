import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SETS, cards, matches } from '../lib/cards'
import { formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'

const SORTS = {
  name: ['Name', (a, b) => a.card.name.localeCompare(b.card.name)],
  low: ['Lowest price', (a, b) => (a.s?.from ?? Infinity) - (b.s?.from ?? Infinity)],
  vendors: ['Most vendors', (a, b) => (b.s?.sellers ?? 0) - (a.s?.sellers ?? 0)],
  market: ['Market value', (a, b) => b.card.marketPrice - a.card.marketPrice],
}

// Home page: search the card database and see who has each card
export default function Lookup() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const set = params.get('set') ?? ''
  const sort = SORTS[params.get('sort')] ? params.get('sort') : 'name'
  const inStock = params.get('stock') === '1'
  const { data: summary, error } = useApi('/summary')

  const update = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const rows = useMemo(
    () =>
      cards
        .map((card) => ({ card, s: summary?.[card.id] }))
        .filter(({ card, s }) => (!set || card.set === set) && (!inStock || s) && matches(card, q))
        .sort(SORTS[sort][1]),
    [summary, q, set, sort, inStock],
  )

  return (
    <div className="page py-10">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-4xl font-bold sm:text-5xl">Who has the card you want?</h1>
        <p className="mt-3 text-slate-400">
          Search {cards.length} cards across every vendor on the site. See their prices, turn a 3D scan of the actual copy, and check what
          the card really sold for.
        </p>
        <input
          className="input mt-6 py-3 text-base"
          type="search"
          placeholder="Card name, set or number, e.g. Umbreon 161"
          value={q}
          onChange={(e) => update('q', e.target.value)}
          aria-label="Search cards"
          autoFocus
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">{rows.length === 1 ? '1 card' : `${rows.length} cards`}</p>
        <div className="flex flex-wrap items-center gap-3">
          <select className="input w-auto" value={set} onChange={(e) => update('set', e.target.value)} aria-label="Set">
            <option value="">All sets</option>
            {SETS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="input w-auto" value={sort} onChange={(e) => update('sort', e.target.value)} aria-label="Sort">
            {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>Sort: {label}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={inStock} onChange={(e) => update('stock', e.target.checked ? '1' : '')} />
            In stock only
          </label>
        </div>
      </div>
      {error && <p className="mt-3 rounded-lg border border-rose-400/40 p-3 text-sm text-rose-200">Couldn't load vendor stock: {error}</p>}

      {rows.length === 0 ? (
        <div className="panel mt-4 p-10 text-center text-slate-400">No cards match. Try a shorter search.</div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {rows.map(({ card, s }) => (
            <li key={card.id}>
              <Link to={`/cards/${card.id}`} className="group panel flex h-full flex-col p-3 transition hover:-translate-y-1 hover:border-slate-500">
                <div className="aspect-[5/7] overflow-hidden rounded-lg bg-ink-800">
                  <img src={card.image} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                </div>
                <h2 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug">{card.name}</h2>
                <p className="truncate text-xs text-slate-400">{card.set} · #{card.number}</p>
                <div className="mt-auto pt-2 text-xs">
                  {s ? (
                    <>
                      <p className="font-display text-base font-bold text-white">from {formatPrice(s.from)}</p>
                      <p className="text-mint-400">
                        {s.sellers} vendor{s.sellers === 1 ? '' : 's'} · {s.copies} cop{s.copies === 1 ? 'y' : 'ies'}
                      </p>
                    </>
                  ) : (
                    <p className="text-slate-500">{summary ? 'No vendor has it right now' : ' '}</p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
