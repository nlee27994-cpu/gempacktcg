import { Link, useParams, useSearchParams } from 'react-router-dom'
import Card3DViewer from '../components/Card3DViewer'
import RecentSales from '../components/RecentSales'
import { getCard, isHolo } from '../lib/cards'
import { formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'
import NotFound from './NotFound'

export default function CardPage() {
  const { id } = useParams()
  const card = getCard(id)
  if (!card) return <NotFound message="That card isn't in the database." />
  return <CardDetail key={id} card={card} />
}

function CardDetail({ card }) {
  const { data, error } = useApi(`/cards/${card.id}/listings`)
  const [params, setParams] = useSearchParams()
  const listings = data?.listings ?? []
  const selected = listings.find((l) => l.id === params.get('copy')) ?? listings.find((l) => l.scans.front) ?? null
  const choose = (id) => setParams(id ? { copy: id } : {}, { replace: true })

  return (
    <div className="page py-8">
      <nav className="mb-6 text-sm text-slate-400">
        <Link to="/" className="hover:text-white">Find a card</Link>
        <span className="mx-2">/</span>
        <span className="text-slate-200">{card.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <Card3DViewer
            key={selected?.id ?? 'stock'}
            front={selected?.scans.front ?? card.image}
            back={selected?.scans.back ?? null}
            alt={`${card.name}, ${card.set} #${card.number}`}
            holo={!selected && isHolo(card)}
            label={selected ? `${selected.vendor.name}'s copy · ${selected.condition}` : 'Stock image'}
          />
          {selected && (
            <p className="mt-3 text-center text-sm text-slate-400">
              This is the real card {selected.vendor.name} is selling.{' '}
              <button className="font-semibold text-brand-300 hover:underline" onClick={() => choose(null)}>Show stock image</button>
            </p>
          )}
        </div>

        <div>
          <span className="rounded-full bg-ink-800 px-2.5 py-1 text-xs font-semibold text-slate-300">{card.rarity}</span>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{card.name}</h1>
          <p className="mt-1 text-slate-400">{card.set} · #{card.number}</p>
          <p className="mt-5 text-sm text-slate-400">
            Market (Near Mint): <span className="font-display text-2xl font-bold text-white">{formatPrice(card.marketPrice)}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            TCGplayer market price{card.priceAsOf && `, as of ${card.priceAsOf}`}.{' '}
            {card.priceUrl && <a href={card.priceUrl} target="_blank" rel="noreferrer" className="text-brand-300 hover:underline">Source ↗</a>}
          </p>

          <h2 className="mb-3 mt-8 text-xl font-semibold">
            Who has it {data && <span className="text-sm font-normal text-slate-400">({listings.length} listing{listings.length === 1 ? '' : 's'})</span>}
          </h2>
          {error && <p className="panel p-4 text-sm text-rose-300">{error}</p>}
          {!data && !error && <div className="panel h-32 animate-pulse" />}
          {data && listings.length === 0 && <p className="panel p-4 text-sm text-slate-400">No vendor has this card right now.</p>}
          {listings.length > 0 && (
            <ul className="panel divide-y divide-ink-700">
              {listings.map((l) => (
                <li key={l.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${selected?.id === l.id ? 'bg-ink-800/70' : ''}`}>
                  <div className="min-w-0 flex-1 basis-full sm:basis-0">
                    <Link to={`/vendors/${l.vendor.slug}`} className="text-sm font-semibold hover:underline">{l.vendor.name}</Link>
                    <p className="text-xs text-slate-400">
                      {l.condition} · {l.qty} available{l.vendor.city && ` · ${l.vendor.city}`}
                    </p>
                    {l.notes && <p className="mt-0.5 text-xs italic text-slate-400">“{l.notes}”</p>}
                  </div>
                  <span className="mr-auto font-display text-lg font-bold tabular-nums sm:mr-0">{formatPrice(l.price)}</span>
                  <div className="flex gap-2">
                    {l.scans.front ? (
                      <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => choose(l.id)} disabled={selected?.id === l.id}>
                        {selected?.id === l.id ? 'Viewing' : '3D scan'}
                      </button>
                    ) : (
                      <span className="hidden self-center px-1 text-[11px] text-slate-500 sm:inline">No scan</span>
                    )}
                    <ContactButton listing={l} card={card} />
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mb-3 mt-8 text-xl font-semibold">Last 5 sales</h2>
          <RecentSales cardId={card.id} />
        </div>
      </div>
    </div>
  )
}

// Buyers deal with the vendor directly: email them about this listing, or visit their site
function ContactButton({ listing, card }) {
  const { email, website } = listing.vendor
  if (email) {
    const subject = `${card.name} (${card.set} #${card.number}), ${listing.condition}, ${formatPrice(listing.price)}`
    const body = `Hi, I found your listing on Card Lookup and would like to buy:\n\n${subject}\n${location.origin}/cards/${card.id}?copy=${listing.id}\n\nIs it still available?`
    return (
      <a className="btn-primary px-3 py-1.5 text-xs" href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>
        Contact
      </a>
    )
  }
  if (website) return <a className="btn-primary px-3 py-1.5 text-xs" href={website} target="_blank" rel="noreferrer">Visit store ↗</a>
  return <Link className="btn-ghost px-3 py-1.5 text-xs" to={`/vendors/${listing.vendor.slug}`}>Store info</Link>
}
