import { useApi } from '../lib/useApi'
import { daysAgo, formatPrice } from '../lib/format'

// The last 5 sales of a card, from GET /api/cards/:id/sales
export default function RecentSales({ cardId }) {
  const { data, error } = useApi(`/cards/${cardId}/sales?limit=5`)
  if (error) return <p className="panel p-4 text-sm text-rose-300">Couldn't load recent sales: {error}</p>
  if (!data) return <div className="panel h-64 animate-pulse" aria-label="Loading recent sales" />

  const { sales, reported, marketPrice } = data
  const avg = sales.reduce((s, x) => s + x.price, 0) / sales.length
  const max = Math.max(...sales.map((s) => s.price))

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-ink-700 px-4 py-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400">Average of last {sales.length}</p>
          <p className="font-display text-2xl font-bold">{formatPrice(avg)}</p>
        </div>
        <p className="text-xs text-slate-400">
          Market (Near Mint): <span className="text-slate-200">{formatPrice(marketPrice)}</span>
        </p>
      </div>
      <ol className="divide-y divide-ink-700">
        {sales.map((s) => (
          <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate text-slate-200">
                {s.condition}
                {s.sample ? (
                  <span className="ml-2 rounded bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-inset ring-amber-400/30">Sample</span>
                ) : (
                  <span className="ml-2 rounded bg-mint-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-mint-400 ring-1 ring-inset ring-mint-500/30">Reported sale</span>
                )}
              </p>
              <p className="text-xs text-slate-500">
                {daysAgo(s.soldAt)}
                {s.vendor && ` · sold by ${s.vendor}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-ink-800 sm:block" aria-hidden="true">
                <div className="h-full rounded-full bg-brand-400/80" style={{ width: `${(s.price / max) * 100}%` }} />
              </div>
              <span className="w-24 text-right font-semibold tabular-nums">{formatPrice(s.price)}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-ink-700 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
        {reported === 0
          ? 'No vendor has reported a sale of this card yet. These are sample sales based on the market price.'
          : reported < sales.length
            ? `${reported} sale${reported === 1 ? '' : 's'} reported by vendors; the rest are samples based on the market price.`
            : 'All sales reported by vendors on this site.'}{' '}
        API: <code className="text-slate-400">GET /api/cards/{cardId}/sales</code>
      </p>
    </div>
  )
}
