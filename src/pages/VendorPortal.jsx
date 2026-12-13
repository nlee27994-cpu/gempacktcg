import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Card3DViewer from '../components/Card3DViewer'
import RarityBadge from '../components/RarityBadge'
import { newListingId, scanKey, useVendor } from '../context/VendorContext'
import { cards, getCard } from '../lib/cardDb'
import { formatPrice } from '../lib/format'
import { deleteScan, fileToScan, getScan, putScan } from '../lib/scanStore'

const CONDITIONS = { 'Near Mint': 1, 'Lightly Played': 0.85, 'Moderately Played': 0.65 }

// Where vendors open a store and list cards (with front and back scans) for the Card Lookup
export default function VendorPortal() {
  const { profile } = useVendor()
  return (
    <div className="container-page py-8">
      <nav className="mb-6 text-sm text-slate-400">
        <Link to="/vendors" className="hover:text-white">Vendors</Link>
        <span className="mx-2">/</span>
        <span className="text-slate-200">Vendor portal</span>
      </nav>
      {profile ? <Dashboard /> : <OpenStore />}
    </div>
  )
}

function OpenStore() {
  const { openStore } = useVendor()
  const [form, setForm] = useState({ name: '', city: '', about: '' })
  const [error, setError] = useState(null)
  const submit = (e) => {
    e.preventDefault()
    const r = openStore(form)
    if (r.error) setError(r.error)
  }
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-bold">Sell through the Card Lookup</h1>
      <p className="mt-2 text-slate-400">
        Open a vendor store, add the cards you have with a photo of the front and back, and buyers will find your copies when they
        look a card up. They can turn your scan in 3D before buying.
      </p>
      <form onSubmit={submit} className="panel mt-6 space-y-4 p-5">
        <label className="block">
          <span className="label">Store name</span>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={40} />
        </label>
        <label className="block">
          <span className="label">City (optional)</span>
          <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={40} />
        </label>
        <label className="block">
          <span className="label">About your store (optional)</span>
          <textarea className="input" rows={3} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} maxLength={200} />
        </label>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <button className="btn-primary w-full">Open my store</button>
        <p className="text-xs text-slate-500">Demo: your store and listings are saved in this browser only.</p>
      </form>
    </div>
  )
}

function Dashboard() {
  const { profile, listings, closeStore, removeListing, allListings } = useVendor()
  const [editing, setEditing] = useState(null) // null | 'new' | listing
  const live = allListings().filter((l) => l.mine)
  const sold = live.reduce((s, l) => s + (l.qty - l.available), 0)

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">Vendor portal</p>
          <h1 className="text-3xl font-bold">{profile.name}</h1>
          <p className="text-sm text-slate-400">
            {listings.length} listing{listings.length === 1 ? '' : 's'} · {sold} sold
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => setEditing('new')}>+ List a card</button>
          <button
            className="btn-ghost"
            onClick={() => window.confirm('Close your store? All your listings and scans are removed.') && closeStore()}
          >
            Close store
          </button>
        </div>
      </div>

      {editing && <ListingForm key={editing === 'new' ? 'new' : editing.id} listing={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}

      <div className="panel mt-6 overflow-x-auto">
        {listings.length === 0 ? (
          <p className="p-8 text-center text-slate-400">No cards listed yet. Click “List a card” to add your first one.</p>
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-slate-400">
              <tr className="border-b border-navy-700">
                <th className="px-4 py-3">Card</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Scans</th>
                <th className="px-4 py-3 text-right">Left / listed</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-700">
              {live.map((l) => {
                const card = getCard(l.apiId)
                return (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5">
                      <Link to={`/cards/${l.apiId}?copy=${l.id}`} className="flex items-center gap-3 hover:underline">
                        <img src={card.image} alt="" className="h-12 w-[34px] rounded object-cover" />
                        <span>
                          <span className="block font-semibold">{card.name}</span>
                          <span className="text-xs text-slate-400">{card.set} #{card.number}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">{l.condition}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-300">
                      {[l.scans?.front && 'Front', l.scans?.back && 'Back'].filter(Boolean).join(' + ') || <span className="text-amber-300">None</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.available} / {l.qty}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatPrice(l.price)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button className="text-xs font-semibold text-emerald-300 hover:underline" onClick={() => setEditing(listings.find((x) => x.id === l.id))}>Edit</button>
                      <button className="ml-3 text-xs font-semibold text-rose-300 hover:underline" onClick={() => window.confirm('Remove this listing?') && removeListing(l.id)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

function CardPicker({ value, onChange }) {
  const [q, setQ] = useState('')
  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return cards.filter((c) => words.every((w) => `${c.name} ${c.set} ${c.number}`.toLowerCase().includes(w))).slice(0, 8)
  }, [q])
  const card = value && getCard(value)

  if (card) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-navy-500 bg-navy-950/70 p-2">
        <img src={card.image} alt="" className="h-14 w-10 rounded object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{card.name}</p>
          <p className="flex items-center gap-2 text-xs text-slate-400">
            {card.set} #{card.number} <RarityBadge rarity={card.rarity} />
          </p>
        </div>
        <button type="button" className="text-xs font-semibold text-emerald-300 hover:underline" onClick={() => onChange(null)}>Change</button>
      </div>
    )
  }
  return (
    <div className="relative">
      <input className="input" type="search" placeholder="Search the card database, e.g. Pikachu 238" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      {matches.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-navy-500 bg-navy-900 shadow-xl">
          {matches.map((c) => (
            <li key={c.apiId}>
              <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-navy-800" onClick={() => onChange(c.apiId)}>
                <img src={c.image} alt="" className="h-10 w-7 rounded object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.name}</span>
                  <span className="text-xs text-slate-400">{c.set} #{c.number}</span>
                </span>
                <span className="text-xs text-slate-400">{formatPrice(c.marketPrice)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {q && matches.length === 0 && <p className="mt-1 text-xs text-slate-500">No card matches.</p>}
    </div>
  )
}

function ScanInput({ side, value, onChange }) {
  const [error, setError] = useState(null)
  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setError(null)
      onChange(await fileToScan(file))
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <div>
      <span className="label">{side} scan</span>
      <div className="flex items-center gap-3">
        <div className="flex aspect-[5/7] w-16 items-center justify-center overflow-hidden rounded-md border border-dashed border-navy-500 bg-navy-950/70 text-[10px] text-slate-500">
          {value ? <img src={value} alt={`${side} scan`} className="h-full w-full object-cover" /> : 'None'}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="btn-ghost cursor-pointer px-3 py-1.5 text-xs">
            {value ? 'Replace' : 'Upload or take photo'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} />
          </label>
          {value && (
            <button type="button" className="text-left text-xs text-rose-300 hover:underline" onClick={() => onChange(null)}>Remove</button>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-rose-300">{error}</p>}
    </div>
  )
}

function ListingForm({ listing, onDone }) {
  const { profile, saveListing } = useVendor()
  const [id] = useState(() => listing?.id ?? newListingId(profile.slug))
  const [form, setForm] = useState(() => ({
    apiId: listing?.apiId ?? null,
    condition: listing?.condition ?? 'Near Mint',
    price: listing?.price ?? '',
    qty: listing?.qty ?? 1,
    notes: listing?.notes ?? '',
  }))
  // undefined = not loaded yet / unchanged; null = none
  const [scans, setScans] = useState({ front: undefined, back: undefined })
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const card = form.apiId && getCard(form.apiId)

  // Load the existing scans when editing
  useEffect(() => {
    if (!listing) return setScans({ front: null, back: null })
    Promise.all([getScan(scanKey(id, 'front')), getScan(scanKey(id, 'back'))]).then(([front, back]) => setScans({ front: front ?? null, back: back ?? null }))
  }, [listing, id])

  const suggested = card ? Math.round(card.marketPrice * CONDITIONS[form.condition] * 100) / 100 : null

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    if (!form.apiId) return setError('Pick the card you are listing.')
    setSaving(true)
    try {
      for (const side of ['front', 'back']) {
        if (scans[side]) await putScan(scanKey(id, side), scans[side])
        else if (scans[side] === null) await deleteScan(scanKey(id, side))
      }
    } catch {
      setSaving(false)
      return setError('Could not save the scans in this browser (storage may be full or blocked).')
    }
    const r = saveListing({ ...form, id, listedAt: listing?.listedAt, scans: { front: Boolean(scans.front), back: Boolean(scans.back) } })
    setSaving(false)
    if (r.error) return setError(r.error)
    onDone()
  }

  return (
    <form onSubmit={submit} className="panel mt-6 grid gap-6 p-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">{listing ? 'Edit listing' : 'List a card'}</h2>
        <div>
          <span className="label">Card</span>
          <CardPicker value={form.apiId} onChange={(apiId) => setForm({ ...form, apiId })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label>
            <span className="label">Condition</span>
            <select className="input" value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>
              {Object.keys(CONDITIONS).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Price (USD)</span>
            <input className="input" type="number" min="0.1" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </label>
          <label>
            <span className="label">Quantity</span>
            <input className="input" type="number" min="1" max="99" step="1" required value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
          </label>
        </div>
        {suggested !== null && (
          <p className="text-xs text-slate-400">
            Market for {form.condition}: <span className="text-slate-200">{formatPrice(suggested)}</span>{' '}
            <button type="button" className="font-semibold text-emerald-300 hover:underline" onClick={() => setForm({ ...form, price: suggested })}>Use this price</button>
          </p>
        )}
        <label className="block">
          <span className="label">Notes for buyers (optional)</span>
          <input className="input" maxLength={280} placeholder="e.g. Light whitening on the back corner" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <ScanInput side="Front" value={scans.front} onChange={(v) => setScans((s) => ({ ...s, front: v }))} />
          <ScanInput side="Back" value={scans.back} onChange={(v) => setScans((s) => ({ ...s, back: v }))} />
        </div>
        <p className="text-xs text-slate-500">
          Lay the card flat on a dark surface and photograph it straight on. Photos are cropped to the card's shape. Without a front scan,
          buyers see the stock image.
        </p>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : listing ? 'Save changes' : 'List card'}</button>
          <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
        </div>
      </div>

      <div>
        <p className="label text-center">Buyer's 3D preview</p>
        <Card3DViewer
          front={scans.front || card?.imageLarge}
          back={scans.front ? scans.back : null}
          alt={card ? card.name : 'Pick a card'}
          label={scans.front ? 'Your scan' : card ? 'Stock image' : null}
        />
      </div>
    </form>
  )
}
