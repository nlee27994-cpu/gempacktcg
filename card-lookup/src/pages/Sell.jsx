import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Card3DViewer from '../components/Card3DViewer'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CONDITIONS, CONDITION_VALUE, cards, getCard, matches } from '../lib/cards'
import { formatPrice } from '../lib/format'
import { fileToScan } from '../lib/scan'
import { useApi } from '../lib/useApi'

// For vendors: create an account or sign in, then manage listings
export default function Sell() {
  const { vendor, ready } = useAuth()
  if (!ready) return <div className="page py-10"><div className="panel h-64 animate-pulse" /></div>
  return <div className="page py-10">{vendor ? <Dashboard /> : <Join />}</div>
}

// ---------- sign up / sign in ----------

function Join() {
  const [mode, setMode] = useState('signup')
  return (
    <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-2">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">List your cards where buyers are looking</h1>
        <ul className="mt-6 space-y-4 text-slate-300">
          {[
            ['Free to list', 'Add each card with its condition, price and quantity. Buyers contact you directly, so there are no fees.'],
            ['Show the real copy', 'Photograph the front and back. Buyers turn your scan in 3D, so they can check corners and centering before they ask.'],
            ['Real sales history', 'Mark copies sold when they sell. Each sale is added to the card’s public sales history.'],
          ].map(([t, d]) => (
            <li key={t}>
              <p className="font-semibold text-white">{t}</p>
              <p className="text-sm text-slate-400">{d}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="panel p-6">
        <div className="mb-5 grid grid-cols-2 rounded-lg bg-ink-950/70 p-1 text-sm">
          {[['signup', 'Create a store'], ['signin', 'Sign in']].map(([k, label]) => (
            <button key={k} className={`rounded-md py-2 font-semibold ${mode === k ? 'bg-ink-700 text-white' : 'text-slate-400'}`} onClick={() => setMode(k)}>
              {label}
            </button>
          ))}
        </div>
        {mode === 'signup' ? <SignUp /> : <SignIn />}
      </div>
    </div>
  )
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

function useSubmit(fn) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e?.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return { submit, error, busy }
}

function SignUp() {
  const { signUp } = useAuth()
  const [f, setF] = useState({ name: '', email: '', password: '', city: '', website: '', about: '', showEmail: true })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const { submit, error, busy } = useSubmit(() => signUp(f))
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Store name"><input className="input" value={f.name} onChange={set('name')} required minLength={3} maxLength={40} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email"><input className="input" type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></Field>
        <Field label="Password"><input className="input" type="password" value={f.password} onChange={set('password')} required minLength={8} autoComplete="new-password" /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={f.showEmail} onChange={set('showEmail')} />
        Show this email to buyers so they can contact me
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City (optional)"><input className="input" value={f.city} onChange={set('city')} maxLength={60} /></Field>
        <Field label="Website (optional)"><input className="input" value={f.website} onChange={set('website')} maxLength={200} placeholder="yourstore.com" /></Field>
      </div>
      <Field label="About your store (optional)"><textarea className="input" rows={2} value={f.about} onChange={set('about')} maxLength={300} /></Field>
      {error && <p className="text-sm text-rose-300">{error}</p>}
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Creating…' : 'Create my store'}</button>
    </form>
  )
}

function SignIn() {
  const { signIn } = useAuth()
  const [f, setF] = useState({ email: '', password: '' })
  const [forgot, setForgot] = useState(false)
  const { submit, error, busy } = useSubmit(() => signIn(f))
  if (forgot) return <Forgot email={f.email} onBack={() => setForgot(false)} />
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoComplete="email" /></Field>
      <Field label="Password"><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required autoComplete="current-password" /></Field>
      {error && <p className="text-sm text-rose-300">{error}</p>}
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <button type="button" className="w-full text-center text-sm text-brand-300 hover:underline" onClick={() => setForgot(true)}>Forgot your password?</button>
    </form>
  )
}

function Forgot({ email: start, onBack }) {
  const [email, setEmail] = useState(start)
  const [sent, setSent] = useState(false)
  const { submit, error, busy } = useSubmit(async () => {
    await api('/auth/forgot', { method: 'POST', body: { email } })
    setSent(true)
  })
  if (sent) {
    return (
      <div className="space-y-4 text-sm">
        <p className="text-slate-300">If <span className="font-semibold text-white">{email}</span> has a store, we've sent it a link to choose a new password. It works for 1 hour.</p>
        <button className="btn-ghost w-full" onClick={onBack}>Back to sign in</button>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-slate-300">Enter your account email and we'll send you a link to choose a new password.</p>
      <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></Field>
      {error && <p className="text-sm text-rose-300">{error}</p>}
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
      <button type="button" className="w-full text-center text-sm text-brand-300 hover:underline" onClick={onBack}>Back to sign in</button>
    </form>
  )
}

// Shown until the vendor confirms their email; until then buyers can't see the store
function VerifyBanner() {
  const { vendor } = useAuth()
  const [sent, setSent] = useState(false)
  const { submit, error, busy } = useSubmit(async () => {
    await api('/me/resend-verification', { method: 'POST' })
    setSent(true)
  })
  if (vendor.verified) return null
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">
      <p className="flex-1">
        <span className="font-semibold">Confirm your email to go public.</span> We sent a link to {vendor.loginEmail}. You can list cards now; buyers see
        them once you've confirmed.
      </p>
      {sent ? <span className="text-amber-200">Sent. Check your inbox.</span> : <button className="btn-ghost" onClick={submit} disabled={busy}>Send the link again</button>}
      {error && <p className="w-full text-rose-300">{error}</p>}
    </div>
  )
}

// ---------- dashboard ----------

function Dashboard() {
  const { vendor, signOut, closeStore } = useAuth()
  const { data, error, reload } = useApi('/me/listings')
  const [editing, setEditing] = useState(null) // null | 'new' | listing
  const [profileOpen, setProfileOpen] = useState(false)
  const listings = data ?? []
  const live = listings.filter((l) => l.qty > 0)

  const remove = async (l) => {
    if (!window.confirm(`Remove ${getCard(l.cardId)?.name} from your store?`)) return
    await api(`/me/listings/${l.id}`, { method: 'DELETE' }).catch((e) => alert(e.message))
    reload()
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">Your store</p>
          <h1 className="text-3xl font-bold">{vendor.name}</h1>
          <p className="text-sm text-slate-400">
            {live.length} live listing{live.length === 1 ? '' : 's'} · {live.reduce((s, l) => s + l.qty, 0)} copies ·{' '}
            <Link to={`/s/${vendor.slug}`} className="text-brand-300 hover:underline">Open your store page</Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => setEditing('new')}>+ List a card</button>
          <button className="btn-ghost" onClick={() => setProfileOpen((o) => !o)}>Store details</button>
          <button className="btn-ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>

      <VerifyBanner />
      {profileOpen && (
        <>
          <ProfileForm onDone={() => setProfileOpen(false)} onClose={closeStore} />
          <ChangePassword />
        </>
      )}
      {editing && (
        <ListingForm
          key={editing === 'new' ? 'new' : editing.id}
          listing={editing === 'new' ? null : editing}
          onDone={() => {
            setEditing(null)
            reload()
          }}
        />
      )}

      {error && <p className="panel mt-6 p-4 text-rose-300">{error}</p>}
      <div className="panel mt-6 overflow-x-auto">
        {data && listings.length === 0 ? (
          <p className="p-10 text-center text-slate-400">No cards yet. Click “List a card” to add your first one.</p>
        ) : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-slate-400">
              <tr className="border-b border-ink-700">
                <th className="px-4 py-3">Card</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Scans</th>
                <th className="px-4 py-3 text-right">In stock</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {listings.map((l) => (
                <ListingRow key={l.id} listing={l} onEdit={() => setEditing(l)} onRemove={() => remove(l)} onSold={reload} />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

function ListingRow({ listing: l, onEdit, onRemove, onSold }) {
  const card = getCard(l.cardId)
  const [selling, setSelling] = useState(false)
  const [sale, setSale] = useState({ qty: 1, price: l.price })
  const { submit, error, busy } = useSubmit(async () => {
    await api(`/me/listings/${l.id}/sold`, { method: 'POST', body: { qty: Number(sale.qty), price: Number(sale.price) } })
    setSelling(false)
    onSold()
  })
  return (
    <>
      <tr className={l.qty === 0 ? 'opacity-60' : ''}>
        <td className="px-4 py-2.5">
          <Link to={`/s/${l.vendor.slug}/cards/${l.cardId}?copy=${l.id}`} className="flex items-center gap-3 hover:underline">
            <img src={l.scans.front ?? card.image} alt="" className="h-12 w-[34px] rounded object-cover" />
            <span>
              <span className="block font-semibold">{card.name}</span>
              <span className="text-xs text-slate-400">{card.set} #{card.number}</span>
            </span>
          </Link>
        </td>
        <td className="px-4 py-2.5">{l.condition}</td>
        <td className="px-4 py-2.5 text-xs">
          {[l.scans.front && 'Front', l.scans.back && 'Back'].filter(Boolean).join(' + ') || <span className="text-amber-300">None</span>}
        </td>
        <td className="px-4 py-2.5 text-right tabular-nums">{l.qty || <span className="text-rose-300">Sold out</span>}</td>
        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatPrice(l.price)}</td>
        <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs font-semibold">
          {l.qty > 0 && <button className="text-mint-400 hover:underline" onClick={() => setSelling((s) => !s)}>Mark sold</button>}
          <button className="ml-3 text-brand-300 hover:underline" onClick={onEdit}>Edit</button>
          <button className="ml-3 text-rose-300 hover:underline" onClick={onRemove}>Remove</button>
        </td>
      </tr>
      {selling && (
        <tr>
          <td colSpan={6} className="bg-ink-800/50 px-4 py-3">
            <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
              <p className="text-sm text-slate-300">Record a sale. It's added to the card's public sales history.</p>
              <label className="w-24"><span className="label">Copies</span><input className="input" type="number" min="1" max={l.qty} value={sale.qty} onChange={(e) => setSale({ ...sale, qty: e.target.value })} /></label>
              <label className="w-32"><span className="label">Sold for (each)</span><input className="input" type="number" min="0.1" step="0.01" value={sale.price} onChange={(e) => setSale({ ...sale, price: e.target.value })} /></label>
              <button className="btn-primary" disabled={busy}>Save sale</button>
              <button type="button" className="btn-ghost" onClick={() => setSelling(false)}>Cancel</button>
              {error && <p className="w-full text-sm text-rose-300">{error}</p>}
            </form>
          </td>
        </tr>
      )}
    </>
  )
}

function ProfileForm({ onDone, onClose }) {
  const { vendor, updateProfile } = useAuth()
  const [f, setF] = useState({ email: vendor.email ?? '', city: vendor.city ?? '', website: vendor.website ?? '', about: vendor.about ?? '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { submit, error, busy } = useSubmit(async () => {
    await updateProfile(f)
    onDone()
  })
  const close = () => window.confirm('Close your store? Your account, listings and scans are deleted. This cannot be undone.') && onClose().catch((e) => alert(e.message))
  return (
    <form onSubmit={submit} className="panel mt-6 grid gap-4 p-5 sm:grid-cols-2">
      <h2 className="text-xl font-semibold sm:col-span-2">Store details</h2>
      <Field label="Contact email shown to buyers" hint="Leave empty to hide it."><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="City"><input className="input" value={f.city} onChange={set('city')} maxLength={60} /></Field>
      <Field label="Website"><input className="input" value={f.website} onChange={set('website')} maxLength={200} /></Field>
      <Field label="About"><input className="input" value={f.about} onChange={set('about')} maxLength={300} /></Field>
      {error && <p className="text-sm text-rose-300 sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={busy}>Save</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
        <button type="button" className="btn ml-auto text-rose-300 hover:bg-rose-500/10" onClick={close}>Close store</button>
      </div>
    </form>
  )
}

// Shown under Store details
function ChangePassword() {
  const { changePassword } = useAuth()
  const [f, setF] = useState({ current: '', password: '' })
  const [done, setDone] = useState(false)
  const { submit, error, busy } = useSubmit(async () => {
    await changePassword(f.current, f.password)
    setF({ current: '', password: '' })
    setDone(true)
  })
  return (
    <div className="panel mt-3 p-5">
      <h3 className="font-semibold">Change password</h3>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <label className="w-56"><span className="label">Current password</span><input className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></label>
        <label className="w-56"><span className="label">New password</span><input className="input" type="password" minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <button type="button" className="btn-ghost" disabled={busy || !f.current || f.password.length < 8} onClick={submit}>{busy ? 'Saving…' : 'Change password'}</button>
      </div>
      {done && <p className="mt-2 text-sm text-mint-400">Password changed. Other devices have been signed out.</p>}
      {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
    </div>
  )
}

// ---------- listing form ----------

function CardPicker({ value, onChange }) {
  const [q, setQ] = useState('')
  const found = useMemo(() => (q.trim() ? cards.filter((c) => matches(c, q)).slice(0, 8) : []), [q])
  const card = value && getCard(value)
  if (card) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-ink-600 bg-ink-950/70 p-2">
        <img src={card.image} alt="" className="h-14 w-10 rounded object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{card.name}</p>
          <p className="text-xs text-slate-400">{card.set} #{card.number} · {card.rarity}</p>
        </div>
        <button type="button" className="text-xs font-semibold text-brand-300 hover:underline" onClick={() => onChange(null)}>Change</button>
      </div>
    )
  }
  return (
    <div className="relative">
      <input className="input" type="search" placeholder="Search the card database, e.g. Pikachu 238" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      {found.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-ink-600 bg-ink-900 shadow-xl">
          {found.map((c) => (
            <li key={c.id}>
              <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-ink-800" onClick={() => onChange(c.id)}>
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
      {q && found.length === 0 && <p className="mt-1 text-xs text-slate-500">No card matches.</p>}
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
      <span className="label">{side} photo</span>
      <div className="flex items-center gap-3">
        <div className="flex aspect-[5/7] w-16 items-center justify-center overflow-hidden rounded-md border border-dashed border-ink-500 bg-ink-950/70 text-[10px] text-slate-500">
          {value ? <img src={value} alt={`${side} photo`} className="h-full w-full object-cover" /> : 'None'}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="btn-ghost cursor-pointer px-3 py-1.5 text-xs">
            {value ? 'Replace' : 'Upload or take photo'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} />
          </label>
          {value && <button type="button" className="text-left text-xs text-rose-300 hover:underline" onClick={() => onChange(null)}>Remove</button>}
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-rose-300">{error}</p>}
    </div>
  )
}

function ListingForm({ listing, onDone }) {
  const [f, setF] = useState({
    cardId: listing?.cardId ?? null,
    condition: listing?.condition ?? 'Near Mint',
    price: listing?.price ?? '',
    qty: listing?.qty ?? 1,
    notes: listing?.notes ?? '',
  })
  // Each side: the image to show, and whether it changed
  const [scans, setScans] = useState({ front: listing?.scans.front ?? null, back: listing?.scans.back ?? null })
  const changed = {
    front: scans.front !== (listing?.scans.front ?? null),
    back: scans.back !== (listing?.scans.back ?? null),
  }
  const card = f.cardId && getCard(f.cardId)
  const suggested = card ? Math.round(card.marketPrice * CONDITION_VALUE[f.condition] * 100) / 100 : null

  const { submit, error, busy } = useSubmit(async () => {
    if (!f.cardId) throw new Error('Pick the card you are listing.')
    const body = { ...f, price: Number(f.price), qty: Number(f.qty) }
    const saved = listing ? await api(`/me/listings/${listing.id}`, { method: 'PUT', body }) : await api('/me/listings', { method: 'POST', body })
    for (const side of ['front', 'back']) {
      if (changed[side]) await api(`/me/listings/${saved.id}/scans/${side}`, { method: 'PUT', body: { image: scans[side] } })
    }
    onDone()
  })

  return (
    <form onSubmit={submit} className="panel mt-6 grid gap-6 p-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">{listing ? 'Edit listing' : 'List a card'}</h2>
        <div>
          <span className="label">Card</span>
          <CardPicker value={f.cardId} onChange={(cardId) => setF({ ...f, cardId })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Condition">
            <select className="input" value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })}>
              {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Price (USD)">
            <input className="input" type="number" min="0.1" step="0.01" required value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          </Field>
          <Field label="Quantity">
            <input className="input" type="number" min={listing ? 0 : 1} max="999" step="1" required value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
          </Field>
        </div>
        {suggested !== null && (
          <p className="text-xs text-slate-400">
            Market for {f.condition}: <span className="text-slate-200">{formatPrice(suggested)}</span>{' '}
            <button type="button" className="font-semibold text-brand-300 hover:underline" onClick={() => setF({ ...f, price: suggested })}>Use this price</button>
          </p>
        )}
        <Field label="Notes for buyers (optional)">
          <input className="input" maxLength={280} placeholder="e.g. Light whitening on one back corner" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <ScanInput side="Front" value={scans.front} onChange={(v) => setScans((s) => ({ ...s, front: v }))} />
          <ScanInput side="Back" value={scans.back} onChange={(v) => setScans((s) => ({ ...s, back: v }))} />
        </div>
        <p className="text-xs text-slate-500">
          Lay the card flat on a dark surface and shoot straight down. Photos are cropped to card shape. Without a front photo, buyers see the stock image.
        </p>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : listing ? 'Save changes' : 'List card'}</button>
          <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
        </div>
      </div>
      <div>
        <p className="label text-center">What buyers will see</p>
        <Card3DViewer
          key={`${scans.front ? 'scan' : 'stock'}-${f.cardId}`}
          front={scans.front || card?.image}
          back={scans.front ? scans.back : null}
          alt={card ? card.name : 'Pick a card'}
          label={scans.front ? 'Your photo' : card ? 'Stock image' : null}
        />
      </div>
    </form>
  )
}
