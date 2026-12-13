import { useEffect, useState } from 'react'
import { fetchRecentSales } from '../lib/salesApi'
import { formatPrice } from '../lib/format'

const when = (iso) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
  if (days < 1) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// The last 5 sales of a card, from the sales API (shared/sales-api.js)
export default function RecentSales({ apiId, refreshKey = 0 }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let live = true
    setError(null)
    fetchRecentSales(apiId, 5)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [apiId, refreshKey])

  if (error) return <p className="panel p-4 text-sm text-rose-300">Couldn't load recent sales: {error}</p>
  if (!data) return <div className="panel h-56 animate-pulse" aria-label="Loading recent sales" />

  const { sales, recorded, marketPrice } = data
  const avg = sales.reduce((s, x) => s + x.price, 0) / sales.length
  const max = Math.max(...sales.map((s) => s.price))

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-navy-700 px-4 py-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400">Average of last {sales.length}</p>
          <p className="font-display text-2xl font-bold">{formatPrice(avg)}</p>
        </div>
        <p className="text-xs text-slate-400">
          Market (NM): <span className="text-slate-200">{formatPrice(marketPrice)}</span>
        </p>
      </div>
      <ol className="divide-y divide-navy-700">
        {sales.map((s) => (
          <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate text-slate-200">
                {s.condition}
                {s.sample ? (
                  <span className="ml-2 rounded bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-inset ring-amber-400/30">Sample</span>
                ) : (
                  <span className="ml-2 rounded bg-emerald-gem/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-gem/30">Sold here</span>
                )}
              </p>
              <p className="text-xs text-slate-500">
                {when(s.soldAt)}
                {s.vendor && ` · ${s.vendor}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-navy-800 sm:block" aria-hidden="true">
                <div className="h-full rounded-full bg-emerald-gem/70" style={{ width: `${(s.price / max) * 100}%` }} />
              </div>
              <span className="w-20 text-right font-semibold tabular-nums">{formatPrice(s.price)}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-navy-700 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
        {recorded === 0
          ? 'No sales recorded on Gempack yet. These are sample sales built from the market price.'
          : recorded < sales.length
            ? `${recorded} real sale${recorded === 1 ? '' : 's'} on Gempack; the rest are samples built from the market price.`
            : 'All real sales on Gempack.'}{' '}
        API: <code className="text-slate-400">GET /api/cards/{apiId}/sales</code>
        {data.via === 'browser' && ' (running in your browser: no API server found)'}
      </p>
    </div>
  )
}
