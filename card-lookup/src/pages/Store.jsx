import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Card3DViewer from '../components/Card3DViewer'
import RecentSales from '../components/RecentSales'
import { CONDITIONS, getCard, isHolo, matches } from '../lib/cards'
import { formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'
import NotFound from './NotFound'

// One vendor's store: only the cards this vendor has in stock.
// Buyers reach it from the vendor's own link (/s/<store>), e.g. on their website, socials or a QR code at their table.

const SORTS = {
  name: ['Name', (a, b) => a.card.name.localeCompare(b.card.name)],
  low: ['Price: low to high', (a, b) => a.from - b.from],
  high: ['Price: high to low', (a, b) => b.from - a.from],
  newest: ['Newest', (a, b) => b.listedAt.localeCompare(a.listedAt)],
}

function useStore(slug) {
  return useApi(`/vendors/${slug}`)
}

function StoreHeader({ vendor, compact = false }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = `${location.origin}/s/${vendor.slug}`
    try {
      if (navigator.share) await navigator.share({ title: vendor.name, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 1800)
      }
    } catch {
      // share sheet closed
    }
  }
  return (
    <div className={`flex flex-wrap items-end justify-between gap-4 ${compact ? '' : 'border-b border-ink-700 pb-6'}`}>
      <div className="min-w-0">
        {compact ? (
          <Link to={`/s/${vendor.slug}`} className="font-display text-xl font-bold hover:underline">{vendor.name}</Link>
        ) : (
          <h1 className="text-3xl font-bold sm:text-4xl">{vendor.name}</h1>
        )}
        <p className="mt-1 text-sm text-slate-400">{[vendor.city, vendor.since && `on Card Lookup since ${vendor.since}`].filter(Boolean).join(' · ')}</p>
        {!compact && vendor.about && <p className="mt-2 max-w-2xl text-slate-300">{vendor.about}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {vendor.email && <a className="btn-primary" href={`mailto:${vendor.email}`}>Email the store</a>}
        {vendor.website && <a className="btn-ghost" href={vendor.website} target="_blank" rel="noreferrer">Website ↗</a>}
        {!compact && <button className="btn-ghost" onClick={share}>{copied ? '✓ Link copied' : 'Share store'}</button>}
      </div>
    </div>
  )
}

// ---------- the store's card list ----------

export function StorePage() {
  const { slug } = useParams()
  const { data, error } = useStore(slug)
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const set = params.get('set') ?? ''
  const condition = params.get('condition') ?? ''
  const sort = SORTS[params.get('sort')] ? params.get('sort') : 'name'

  const update = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  // One tile per card, with every copy the store has of it
  const all = useMemo(() => {
    const byCard = new Map()
    for (const l of data?.listings ?? []) {
      const card = getCard(l.cardId)
      if (!card) continue
      const e = byCard.get(l.cardId) ?? { card, copies: [], from: Infinity, qty: 0, listedAt: '', scan: null }
      e.copies.push(l)
      e.from = Math.min(e.from, l.price)
      e.qty += l.qty
      if (l.listedAt > e.listedAt) e.listedAt = l.listedAt
      e.scan ??= l.scans.front ?? null
      byCard.set(l.cardId, e)
    }
    return [...byCard.values()]
  }, [data])

  if (error) return <NotFound message="There's no store at this address." />
  if (!data) return <div className="page py-10"><div className="panel h-72 animate-pulse" /></div>

  const sets = [...new Set(all.map((e) => e.card.set))].sort()
  const rows = all
    .filter((e) => (!set || e.card.set === set) && (!condition || e.copies.some((c) => c.condition === condition)) && matches(e.card, q))
    .sort(SORTS[sort][1])

  return (
    <div className="page py-8">
      <StoreHeader vendor={data.vendor} />

      <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <input
          className="input py-2.5"
          type="search"
          placeholder={`Search ${data.stats.cards} cards at ${data.vendor.name}`}
          value={q}
          onChange={(e) => update('q', e.target.value)}
          aria-label="Search this store"
        />
        <select className="input" value={set} onChange={(e) => update('set', e.target.value)} aria-label="Set">
          <option value="">All sets</option>
          {sets.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="input" value={condition} onChange={(e) => update('condition', e.target.value)} aria-label="Condition">
          <option value="">Any condition</option>
          {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="input" value={sort} onChange={(e) => update('sort', e.target.value)} aria-label="Sort">
          {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>

      <p className="mt-4 text-sm text-slate-400">
        {rows.length === all.length ? `${all.length} card${all.length === 1 ? '' : 's'} in stock` : `${rows.length} of ${all.length} cards`}
      </p>

      {all.length === 0 ? (
        <div className="panel mt-4 p-10 text-center text-slate-400">This store has no cards in stock right now.</div>
      ) : rows.length === 0 ? (
        <div className="panel mt-4 p-10 text-center text-slate-400">
          {data.vendor.name} doesn't have a card that matches. Try a shorter search.
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {rows.map((e) => {
            const conditions = [...new Set(e.copies.map((c) => c.condition))]
            return (
              <li key={e.card.id}>
                <Link to={`/s/${data.vendor.slug}/cards/${e.card.id}`} className="group panel flex h-full flex-col p-3 transition hover:-translate-y-1 hover:border-slate-500">
                  <div className="relative aspect-[5/7] overflow-hidden rounded-lg bg-ink-800">
                    <img src={e.scan ?? e.card.image} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                    {e.scan && <span className="absolute right-1.5 top-1.5 rounded-full bg-ink-950/85 px-2 py-0.5 text-[10px] font-semibold text-brand-300 ring-1 ring-brand-400/40">3D</span>}
                  </div>
                  <h2 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug">{e.card.name}</h2>
                  <p className="truncate text-xs text-slate-400">{e.card.set} · #{e.card.number}</p>
                  <div className="mt-auto pt-2">
                    <p className="font-display text-base font-bold">
                      {e.copies.length > 1 && <span className="text-xs font-normal text-slate-400">from </span>}
                      {formatPrice(e.from)}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {conditions.join(', ')} · {e.qty} in stock
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------- one card in the store ----------

export function StoreCardPage() {
  const { slug, cardId } = useParams()
  const card = getCard(cardId)
  const { data, error } = useStore(slug)
  const [params, setParams] = useSearchParams()

  if (error) return <NotFound message="There's no store at this address." />
  if (!data) return <div className="page py-10"><div className="panel h-96 animate-pulse" /></div>
  const { vendor } = data
  const copies = card ? data.listings.filter((l) => l.cardId === card.id).sort((a, b) => a.price - b.price) : []

  if (!card || copies.length === 0) {
    return (
      <div className="page py-8">
        <StoreHeader vendor={vendor} compact />
        <div className="panel mx-auto mt-10 max-w-md p-8 text-center">
          <h1 className="text-2xl font-bold">Not in stock</h1>
          <p className="mt-2 text-slate-400">{vendor.name} doesn't have {card ? card.name : 'this card'} right now.</p>
          <Link to={`/s/${vendor.slug}`} className="btn-primary mt-5">See what they have</Link>
        </div>
      </div>
    )
  }

  const selected = copies.find((l) => l.id === params.get('copy')) ?? copies.find((l) => l.scans.front) ?? copies[0]
  const scanned = Boolean(selected.scans.front)

  return (
    <div className="page py-8">
      <StoreHeader vendor={vendor} compact />
      <nav className="mb-6 mt-6 text-sm text-slate-400">
        <Link to={`/s/${vendor.slug}`} className="hover:text-white">All cards</Link>
        <span className="mx-2">/</span>
        <span className="text-slate-200">{card.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <Card3DViewer
            key={selected.id}
            front={selected.scans.front ?? card.image}
            back={selected.scans.back ?? null}
            alt={`${card.name}, ${card.set} #${card.number}`}
            holo={!scanned && isHolo(card)}
            label={scanned ? `Photo of this copy · ${selected.condition}` : 'Stock image'}
          />
          {!scanned && <p className="mt-3 text-center text-sm text-slate-400">The store hasn't photographed this copy yet. Ask them for pictures.</p>}
        </div>

        <div>
          <span className="rounded-full bg-ink-800 px-2.5 py-1 text-xs font-semibold text-slate-300">{card.rarity}</span>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{card.name}</h1>
          <p className="mt-1 text-slate-400">{card.set} · #{card.number}</p>

          <h2 className="mb-3 mt-6 text-xl font-semibold">
            {copies.length === 1 ? 'Available' : `${copies.length} copies available`}
          </h2>
          <ul className="panel divide-y divide-ink-700">
            {copies.map((l) => (
              <li key={l.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${selected.id === l.id ? 'bg-ink-800/70' : ''}`}>
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <p className="text-sm font-semibold">{l.condition}</p>
                  <p className="text-xs text-slate-400">{l.qty} in stock</p>
                  {l.notes && <p className="mt-0.5 text-xs italic text-slate-400">“{l.notes}”</p>}
                </div>
                <span className="mr-auto font-display text-2xl font-bold tabular-nums sm:mr-0">{formatPrice(l.price)}</span>
                <div className="flex gap-2">
                  {copies.length > 1 && (
                    <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setParams({ copy: l.id }, { replace: true })} disabled={selected.id === l.id}>
                      {selected.id === l.id ? 'Viewing' : l.scans.front ? 'View in 3D' : 'View'}
                    </button>
                  )}
                  <ContactButton listing={l} card={card} vendor={vendor} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-slate-400">
            Market price (Near Mint): <span className="font-semibold text-slate-200">{formatPrice(card.marketPrice)}</span>
            <span className="text-xs text-slate-500">
              {' '}· TCGplayer{card.priceAsOf && `, ${card.priceAsOf}`}
              {card.priceUrl && (
                <>
                  {' '}
                  <a href={card.priceUrl} target="_blank" rel="noreferrer" className="text-brand-300 hover:underline">Source ↗</a>
                </>
              )}
            </span>
          </p>

          <h2 className="mb-3 mt-8 text-xl font-semibold">Last 5 sales</h2>
          <RecentSales cardId={card.id} />
        </div>
      </div>
    </div>
  )
}

// Buyers deal with the store directly: email them about this copy, or visit their site
function ContactButton({ listing, card, vendor }) {
  if (vendor.email) {
    const subject = `${card.name} (${card.set} #${card.number}), ${listing.condition}, ${formatPrice(listing.price)}`
    const body = `Hi ${vendor.name}, I'd like to buy this card from your Card Lookup store:\n\n${subject}\n${location.origin}/s/${vendor.slug}/cards/${card.id}?copy=${listing.id}\n\nIs it still available?`
    return (
      <a className="btn-primary px-3 py-1.5 text-xs" href={`mailto:${vendor.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>
        Ask to buy
      </a>
    )
  }
  if (vendor.website) return <a className="btn-primary px-3 py-1.5 text-xs" href={vendor.website} target="_blank" rel="noreferrer">Buy on their site ↗</a>
  return null
}
