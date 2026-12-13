import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import RarityBadge from '../components/RarityBadge'
import { useVendor } from '../context/VendorContext'
import { getCard, getVendor, partnerVendors } from '../lib/cardDb'
import { formatPrice } from '../lib/format'
import NotFound from './NotFound'

const statsFor = (listings) => ({
  cards: new Set(listings.map((l) => l.apiId)).size,
  copies: listings.reduce((s, l) => s + l.available, 0),
  value: listings.reduce((s, l) => s + l.price * l.available, 0),
})

// Directory of every vendor store in the Card Lookup
export function VendorDirectory() {
  const { allListings, profile } = useVendor()
  const listings = allListings()
  const stores = [...(profile ? [{ ...profile, mine: true }] : []), ...partnerVendors]

  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Vendors</h1>
          <p className="mt-1 max-w-2xl text-slate-400">
            Card shops selling through Gempack. Every listing shows up in the <Link to="/cards" className="text-emerald-300 hover:underline">Card Lookup</Link>, so
            buyers can compare who has a card before they buy.
          </p>
        </div>
        <Link to="/vendors/portal" className="btn-primary">{profile ? 'Open your vendor portal' : 'Become a vendor'}</Link>
      </div>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stores.map((v) => {
          const s = statsFor(listings.filter((l) => l.vendor === v.slug))
          return (
            <li key={v.slug}>
              <Link to={v.mine ? '/vendors/portal' : `/vendors/${v.slug}`} className="panel flex h-full flex-col p-5 transition hover:border-slate-400/50">
                <p className="font-display text-lg font-bold">
                  {v.name} {v.mine && <span className="ml-1 rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] text-sky-300">You</span>}
                </p>
                <p className="text-xs text-slate-400">{[v.city, v.since && `since ${v.since}`].filter(Boolean).join(' · ')}</p>
                {v.about && <p className="mt-3 text-sm text-slate-300">{v.about}</p>}
                <dl className="mt-auto grid grid-cols-3 gap-2 pt-4 text-center text-xs">
                  {[['Cards', s.cards], ['Copies', s.copies], ['Value', formatPrice(s.value)]].map(([k, val]) => (
                    <div key={k} className="rounded-lg bg-navy-800/70 px-2 py-2">
                      <dt className="text-slate-400">{k}</dt>
                      <dd className="mt-0.5 font-semibold text-slate-100">{val}</dd>
                    </div>
                  ))}
                </dl>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// One partner vendor's whole inventory
export function VendorStore() {
  const { slug } = useParams()
  const vendor = getVendor(slug)
  const { allListings } = useVendor()
  const [q, setQ] = useState('')
  const listings = useMemo(() => allListings().filter((l) => l.vendor === slug), [allListings, slug])

  if (!vendor) return <NotFound />
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = listings
    .map((l) => ({ ...l, card: getCard(l.apiId) }))
    .filter((l) => words.every((w) => `${l.card.name} ${l.card.set} ${l.card.number}`.toLowerCase().includes(w)))
    .sort((a, b) => b.price - a.price)
  const s = statsFor(listings)

  return (
    <div className="container-page py-8">
      <nav className="mb-6 text-sm text-slate-400">
        <Link to="/vendors" className="hover:text-white">Vendors</Link>
        <span className="mx-2">/</span>
        <span className="text-slate-200">{vendor.name}</span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{vendor.name}</h1>
          <p className="mt-1 text-slate-400">{vendor.city} · selling since {vendor.since}</p>
          <p className="mt-2 max-w-2xl text-slate-300">{vendor.about}</p>
        </div>
        <p className="text-sm text-slate-400">
          {s.cards} cards · {s.copies} copies · {formatPrice(s.value)} listed
        </p>
      </div>

      <input className="input mt-6 max-w-sm" type="search" placeholder={`Search ${vendor.name}`} value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="panel mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-slate-400">
            <tr className="border-b border-navy-700">
              <th className="px-4 py-3">Card</th>
              <th className="px-4 py-3">Condition</th>
              <th className="px-4 py-3 text-right">Available</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Market</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-700">
            {shown.map((l) => (
              <tr key={l.id} className="hover:bg-navy-800/50">
                <td className="px-4 py-2.5">
                  <Link to={`/cards/${l.apiId}?copy=${l.id}`} className="flex items-center gap-3">
                    <img src={l.card.image} alt="" loading="lazy" className="h-12 w-[34px] rounded object-cover" />
                    <span>
                      <span className="block font-semibold hover:underline">{l.card.name}</span>
                      <span className="flex items-center gap-2 text-xs text-slate-400">
                        {l.card.set} #{l.card.number} <RarityBadge rarity={l.card.rarity} />
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-slate-300">{l.condition}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.available || <span className="text-rose-300">Sold out</span>}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatPrice(l.price)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-400">{formatPrice(l.card.marketPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-6 text-center text-slate-400">Nothing matches.</p>}
      </div>
    </div>
  )
}
