import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getCard, matches } from '../lib/cards'
import { formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'
import NotFound from './NotFound'

const Stats = ({ stats }) => (
  <dl className="grid grid-cols-3 gap-2 text-center text-xs">
    {[['Cards', stats.cards], ['Copies', stats.copies], ['Listed', formatPrice(stats.value)]].map(([k, v]) => (
      <div key={k} className="rounded-lg bg-ink-800/70 px-2 py-2">
        <dt className="text-slate-400">{k}</dt>
        <dd className="mt-0.5 font-semibold text-slate-100">{v}</dd>
      </div>
    ))}
  </dl>
)

export function VendorDirectory() {
  const { data, error } = useApi('/vendors')
  return (
    <div className="page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Vendors</h1>
          <p className="mt-1 max-w-2xl text-slate-400">Card shops listing their stock on Card Lookup.</p>
        </div>
        <Link to="/sell" className="btn-primary">List your store</Link>
      </div>
      {error && <p className="panel mt-6 p-4 text-rose-300">{error}</p>}
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(data ?? []).map((v) => (
          <li key={v.slug}>
            <Link to={`/vendors/${v.slug}`} className="panel flex h-full flex-col gap-3 p-5 transition hover:border-slate-500">
              <div>
                <p className="font-display text-lg font-bold">
                  {v.name}
                  {v.demo && <span className="ml-2 rounded-full bg-ink-700 px-2 py-0.5 align-middle text-[10px] font-semibold text-slate-400">Demo store</span>}
                </p>
                <p className="text-xs text-slate-400">{[v.city, v.since && `since ${v.since}`].filter(Boolean).join(' · ')}</p>
              </div>
              {v.about && <p className="text-sm text-slate-300">{v.about}</p>}
              <div className="mt-auto"><Stats stats={v.stats} /></div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function VendorStore() {
  const { slug } = useParams()
  const { data, error } = useApi(`/vendors/${slug}`)
  const [q, setQ] = useState('')
  if (error) return <NotFound message={error} />
  if (!data) return <div className="page py-10"><div className="panel h-64 animate-pulse" /></div>

  const { vendor, stats, listings } = data
  const shown = listings
    .map((l) => ({ ...l, card: getCard(l.cardId) }))
    .filter((l) => l.card && matches(l.card, q))
    .sort((a, b) => b.price - a.price)

  return (
    <div className="page py-8">
      <nav className="mb-6 text-sm text-slate-400">
        <Link to="/vendors" className="hover:text-white">Vendors</Link>
        <span className="mx-2">/</span>
        <span className="text-slate-200">{vendor.name}</span>
      </nav>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{vendor.name}</h1>
          <p className="mt-1 text-slate-400">{[vendor.city, vendor.since && `on Card Lookup since ${vendor.since}`].filter(Boolean).join(' · ')}</p>
          {vendor.about && <p className="mt-3 max-w-2xl text-slate-300">{vendor.about}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {vendor.email && <a className="btn-primary" href={`mailto:${vendor.email}`}>Email {vendor.name}</a>}
            {vendor.website && <a className="btn-ghost" href={vendor.website} target="_blank" rel="noreferrer">Website ↗</a>}
          </div>
        </div>
        <div className="self-end"><Stats stats={stats} /></div>
      </div>

      <input className="input mt-8 max-w-sm" type="search" placeholder={`Search ${vendor.name}'s cards`} value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="panel mt-4 overflow-x-auto">
        <table className="w-full min-w-[600px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-slate-400">
            <tr className="border-b border-ink-700">
              <th className="px-4 py-3">Card</th>
              <th className="px-4 py-3">Condition</th>
              <th className="px-4 py-3">Scan</th>
              <th className="px-4 py-3 text-right">Available</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Market</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700">
            {shown.map((l) => (
              <tr key={l.id} className="hover:bg-ink-800/50">
                <td className="px-4 py-2.5">
                  <Link to={`/cards/${l.cardId}?copy=${l.id}`} className="flex items-center gap-3">
                    <img src={l.scans.front ?? l.card.image} alt="" loading="lazy" className="h-12 w-[34px] rounded object-cover" />
                    <span>
                      <span className="block font-semibold hover:underline">{l.card.name}</span>
                      <span className="text-xs text-slate-400">{l.card.set} #{l.card.number}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-slate-300">{l.condition}</td>
                <td className="px-4 py-2.5 text-xs text-slate-400">{l.scans.front ? '✓ 3D' : '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.qty}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatPrice(l.price)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-400">{formatPrice(l.card.marketPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-6 text-center text-slate-400">{listings.length ? 'Nothing matches.' : 'No cards listed right now.'}</p>}
      </div>
    </div>
  )
}
