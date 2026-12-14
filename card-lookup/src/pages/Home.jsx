import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'

// Front page: what Card Lookup is, for vendors, and a list of stores for buyers who land here
export default function Home() {
  const { vendor } = useAuth()
  const { data, error } = useApi('/vendors')
  const [q, setQ] = useState('')
  const stores = (data ?? []).filter((v) => `${v.name} ${v.city}`.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div className="page py-12">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-4xl font-bold sm:text-5xl">Your card shop's own lookup page</h1>
        <p className="mt-4 text-lg text-slate-400">
          List your Pokémon singles with photos of the real cards. Buyers get your own link, search only your stock, turn each card in
          3D, and see what it recently sold for.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {vendor ? (
            <>
              <Link to="/sell" className="btn-primary px-6 py-3 text-base">Manage my store</Link>
              <Link to={`/s/${vendor.slug}`} className="btn-ghost px-6 py-3 text-base">View my store page</Link>
            </>
          ) : (
            <Link to="/sell" className="btn-primary px-6 py-3 text-base">Create your store, free</Link>
          )}
        </div>
      </div>

      <div className="mx-auto mt-14 grid max-w-5xl gap-4 sm:grid-cols-3">
        {[
          ['1. List your cards', 'Pick each card from the database, set condition, price and quantity, and snap the front and back.'],
          ['2. Share your link', 'Your store lives at its own address. Put it on your website, socials, or a QR code at your table.'],
          ['3. Buyers check the card', 'They search your stock, turn your photos in 3D, see the last 5 sales, and message you to buy.'],
        ].map(([t, d]) => (
          <div key={t} className="panel p-5">
            <p className="font-display font-bold">{t}</p>
            <p className="mt-1 text-sm text-slate-400">{d}</p>
          </div>
        ))}
      </div>

      <section className="mx-auto mt-16 max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-bold">Stores</h2>
          <input className="input max-w-xs" type="search" placeholder="Find a store by name or city" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {error && <p className="panel mt-4 p-4 text-rose-300">{error}</p>}
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {stores.map((v) => (
            <li key={v.slug}>
              <Link to={`/s/${v.slug}`} className="panel flex items-center justify-between gap-3 p-4 transition hover:border-slate-500">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">
                    {v.name}
                    {v.demo && <span className="ml-2 rounded-full bg-ink-700 px-2 py-0.5 align-middle text-[10px] font-semibold text-slate-400">Demo</span>}
                  </span>
                  <span className="text-xs text-slate-400">{[v.city, `${v.stats.cards} cards`, `${formatPrice(v.stats.value)} listed`].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-brand-300">Open →</span>
              </Link>
            </li>
          ))}
        </ul>
        {data && stores.length === 0 && <p className="mt-4 text-sm text-slate-400">No store matches.</p>}
      </section>
    </div>
  )
}
