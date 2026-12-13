import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Card3DViewer from '../components/Card3DViewer'
import PriceSource from '../components/PriceSource'
import RarityBadge from '../components/RarityBadge'
import RecentSales from '../components/RecentSales'
import SourceBadge from '../components/SourceBadge'
import { useCart } from '../context/CartContext'
import { scanKey, useVendor } from '../context/VendorContext'
import { getCard, partnerVendors } from '../lib/cardDb'
import { formatPrice } from '../lib/format'
import { isHolo } from '../lib/rarity'
import { useScan } from '../lib/scanStore'
import NotFound from './NotFound'

const vendorLink = (l) => {
  if (l.mine) return '/vendors/portal'
  const slug = l.vendor ?? partnerVendors.find((v) => v.name === l.vendorName)?.slug
  return slug && slug !== 'gempack' ? `/vendors/${slug}` : null
}

export default function CardDetail() {
  const { apiId } = useParams()
  return <CardPage key={apiId} apiId={apiId} />
}

function CardPage({ apiId }) {
  const card = getCard(apiId)
  const { listingsFor } = useVendor()
  const { add, items } = useCart()
  const [params, setParams] = useSearchParams()
  const [added, setAdded] = useState(null)

  if (!card) return <NotFound />

  const listings = listingsFor(apiId)
  const selected = listings.find((l) => l.id === params.get('copy')) ?? listings.find((l) => l.scans?.front) ?? null
  const choose = (id) => setParams(id ? { copy: id } : {}, { replace: true })

  const addToCart = (l) => {
    add(l.id, 1)
    setAdded(l.id)
    setTimeout(() => setAdded((a) => (a === l.id ? null : a)), 1600)
  }

  return (
    <div className="container-page py-8">
      <nav className="mb-6 text-sm text-slate-400">
        <Link to="/cards" className="hover:text-white">Card Lookup</Link>
        <span className="mx-2">/</span>
        <span className="text-slate-200">{card.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <Viewer card={card} listing={selected} />
          {selected && (
            <p className="mt-3 text-center text-sm text-slate-400">
              Showing {selected.mine ? 'your' : `${selected.vendorName}'s`} {selected.condition} copy ·{' '}
              <button className="font-semibold text-emerald-300 hover:underline" onClick={() => choose(null)}>Show stock image</button>
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap gap-2">
            <RarityBadge rarity={card.rarity} />
            {card.officialRarity && <span className="rounded-full bg-navy-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">{card.officialRarity}</span>}
          </div>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{card.name}</h1>
          <p className="mt-1 text-slate-400">{card.set} · #{card.number}</p>
          <p className="mt-5 text-sm text-slate-400">
            Market (Near Mint, raw): <span className="font-display text-2xl font-bold text-white">{formatPrice(card.marketPrice)}</span>
          </p>
          <PriceSource source={card.priceSource} />

          <h2 className="mb-3 mt-8 text-xl font-semibold">
            Who has it <span className="text-sm font-normal text-slate-400">({listings.filter((l) => l.available).length} in stock)</span>
          </h2>
          {listings.length === 0 ? (
            <p className="panel p-4 text-sm text-slate-400">No vendor has this card right now.</p>
          ) : (
            <ul className="panel divide-y divide-navy-700">
              {listings.map((l) => {
                const link = vendorLink(l)
                const inCart = items.find((i) => i.id === l.id)?.qty ?? 0
                const left = l.available - inCart
                return (
                  <li key={l.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${selected?.id === l.id ? 'bg-navy-800/60' : ''}`}>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {link ? <Link to={link} className="hover:underline">{l.mine ? `${l.vendorName} (you)` : l.vendorName}</Link> : l.vendorName}
                        <SourceBadge source={l.source ?? 'Vendor'} />
                      </p>
                      <p className="text-xs text-slate-400">
                        {l.condition} · {l.available ? `${l.available} available` : 'Sold out'}
                        {l.notes && ` · “${l.notes}”`}
                      </p>
                    </div>
                    <span className="font-display text-lg font-bold tabular-nums">{formatPrice(l.price)}</span>
                    <div className="flex gap-2">
                      {l.scans?.front ? (
                        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => choose(l.id)} disabled={selected?.id === l.id}>
                          {selected?.id === l.id ? 'Viewing' : '3D scan'}
                        </button>
                      ) : (
                        <span className="hidden px-1 text-[11px] text-slate-500 sm:inline">No scan</span>
                      )}
                      {l.mine ? (
                        <Link to="/vendors/portal" className="btn-ghost px-3 py-1.5 text-xs">Edit</Link>
                      ) : (
                        <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => addToCart(l)} disabled={left <= 0}>
                          {added === l.id ? '✓ Added' : left <= 0 ? (l.available ? 'In cart' : 'Sold out') : 'Add to cart'}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <h2 className="mb-3 mt-8 text-xl font-semibold">Last 5 sales</h2>
          <RecentSales apiId={apiId} refreshKey={items.length} />
        </div>
      </div>
    </div>
  )
}

function Viewer({ card, listing }) {
  const front = useScan(listing?.scans?.front ? scanKey(listing.id, 'front') : null)
  const back = useScan(listing?.scans?.back ? scanKey(listing.id, 'back') : null)
  const scanned = Boolean(listing && front)
  return (
    <Card3DViewer
      key={listing?.id ?? 'stock'}
      front={scanned ? front : card.imageLarge}
      back={scanned ? back : null}
      alt={`${card.name}, ${card.set} #${card.number}`}
      holo={!scanned && isHolo(card.rarity)}
      label={scanned ? `Vendor scan · ${listing.condition}` : 'Stock image'}
    />
  )
}
