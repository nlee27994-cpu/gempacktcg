import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

// Opened from the link in a password-reset email
export function ResetPassword() {
  const [params] = useSearchParams()
  const { resetPassword } = useAuth()
  const navigate = useNavigate()
  const [pw, setPw] = useState({ a: '', b: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const token = params.get('token') ?? ''

  const submit = async (e) => {
    e.preventDefault()
    if (pw.a !== pw.b) return setError('The two passwords are different.')
    setBusy(true)
    setError(null)
    try {
      await resetPassword(token, pw.a)
      navigate('/sell', { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="page py-16">
      <form onSubmit={submit} className="panel mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        <label className="block">
          <span className="label">New password</span>
          <input className="input" type="password" minLength={8} required autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
        </label>
        <label className="block">
          <span className="label">Type it again</span>
          <input className="input" type="password" minLength={8} required autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
        </label>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <button className="btn-primary w-full py-2.5" disabled={busy || !token}>{busy ? 'Saving…' : 'Save and sign in'}</button>
        <p className="text-xs text-slate-500">This signs you out on every other device.</p>
      </form>
    </div>
  )
}

// Opened from the link in a confirm-your-email email
export function VerifyEmail() {
  const [params] = useSearchParams()
  const { vendor, refresh } = useAuth()
  const [state, setState] = useState({ status: 'working' })
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    api('/auth/verify', { method: 'POST', body: { token: params.get('token') ?? '' } })
      .then(() => {
        setState({ status: 'done' })
        if (vendor) refresh().catch(() => {})
      })
      .catch((e) => setState({ status: 'error', error: e.message }))
  }, [params, vendor, refresh])

  return (
    <div className="page py-16">
      <div className="panel mx-auto max-w-md p-6 text-center">
        {state.status === 'working' && <p className="text-slate-300">Confirming your email…</p>}
        {state.status === 'done' && (
          <>
            <h1 className="text-2xl font-bold">Email confirmed</h1>
            <p className="mt-2 text-slate-400">Your store is now public, so buyers can find your cards.</p>
            <Link to="/sell" className="btn-primary mt-5">Go to my store</Link>
          </>
        )}
        {state.status === 'error' && (
          <>
            <h1 className="text-2xl font-bold">That link didn't work</h1>
            <p className="mt-2 text-slate-400">{state.error}</p>
            <Link to="/sell" className="btn-ghost mt-5">Go to my store</Link>
          </>
        )}
      </div>
    </div>
  )
}
