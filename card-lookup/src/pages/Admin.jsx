import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { getCard } from '../lib/cards'
import { daysAgo, formatPrice } from '../lib/format'

// Site owner's page: remove stores and reported sales. Needs the ADMIN_KEY set on the Worker.
// The key is kept only for this browser tab.
const KEY = 'card-lookup-admin'

export default function Admin() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY) ?? '')
  const [input, setInput] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('stores')

  const load = async (k = key) => {
    setError(null)
    try {
      setData(await api('/admin/overview', { headers: { 'x-admin-key': k } }))
      sessionStorage.setItem(KEY, k)
      setKey(k)
    } catch (e) {
      setError(e.message)
      if (e.status === 401) sessionStorage.removeItem(KEY)
    }
  }
  const remove = async (path, what) => {
    if (!window.confirm(`Remove ${what}? This cannot be undone.`)) return
    try {
      await api(path, { method: 'DELETE', headers: { 'x-admin-key': key } })
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  if (!data) {
    return (
      <div className="page py-16">
        <form
          className="panel mx-auto max-w-md space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault()
            load(input || key)
          }}
        >
          <h1 className="text-2xl font-bold">Site admin</h1>
          <p className="text-sm text-slate-400">Enter the admin key (the ADMIN_KEY secret on your Cloudflare Worker).</p>
          <input className="input" type="password" value={input} onChange={(e) => setInput(e.target.value)} placeholder={key ? 'Saved for this tab' : 'Admin key'} autoFocus />
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <button className="btn-primary w-full">Open</button>
        </form>
      </div>
    )
  }

  return (
    <div className="page py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold">Site admin</h1>
        <button
          className="btn-ghost"
          onClick={() => {
            sessionStorage.removeItem(KEY)
            setKey('')
            setData(null)
          }}
        >
          Lock
        </button>
      </div>
      <div className="mt-6 flex gap-2">
        {[['stores', `Stores (${data.vendors.length})`], ['sales', `Reported sales (${data.sales.length})`]].map(([k, label]) => (
          <button key={k} className={tab === k ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}

      <div className="panel mt-4 overflow-x-auto">
        {tab === 'stores' ? (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-slate-400">
              <tr className="border-b border-ink-700">
                <th className="px-4 py-3">Store</th>
                <th className="px-4 py-3">Sign-in email</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Copies</th>
                <th className="px-4 py-3 text-right">Listed</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {data.vendors.map((v) => (
                <tr key={v.slug}>
                  <td className="px-4 py-2.5">
                    {v.verified ? <Link to={`/vendors/${v.slug}`} className="font-semibold hover:underline">{v.name}</Link> : <span className="font-semibold">{v.name}</span>}
                    <span className="block text-xs text-slate-500">{v.city}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{v.loginEmail ?? <span className="text-slate-500">none (demo)</span>}</td>
                  <td className="px-4 py-2.5 text-xs">{v.demo ? 'Demo' : v.verified ? <span className="text-mint-400">Public</span> : <span className="text-amber-300">Email not confirmed</span>}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{v.stats.copies}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatPrice(v.stats.value)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button className="text-xs font-semibold text-rose-300 hover:underline" onClick={() => remove(`/admin/vendors/${v.slug}`, `${v.name} and all its listings`)}>Remove store</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : data.sales.length === 0 ? (
          <p className="p-8 text-center text-slate-400">No sales reported yet.</p>
        ) : (
          <table className="w-full min-w-[680px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-slate-400">
              <tr className="border-b border-ink-700">
                <th className="px-4 py-3">Card</th>
                <th className="px-4 py-3">Store</th>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Market</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {data.sales.map((s) => {
                const card = getCard(s.cardId)
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5">
                      <Link to={`/cards/${s.cardId}`} className="font-semibold hover:underline">{card?.name ?? s.cardId}</Link>
                      <span className="block text-xs text-slate-500">{s.condition}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{s.vendor}</td>
                    <td className="px-4 py-2.5 text-slate-400">{daysAgo(s.soldAt)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatPrice(s.price)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-400">{card && formatPrice(card.marketPrice)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button className="text-xs font-semibold text-rose-300 hover:underline" onClick={() => remove(`/admin/sales/${s.cardId}/${s.id}`, 'this sale')}>Remove</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
