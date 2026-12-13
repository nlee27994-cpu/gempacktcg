import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span className="font-display text-lg font-bold">
        Card<span className="text-brand-400">Lookup</span>
      </span>
    </span>
  )
}

const LINKS = [
  { to: '/', label: 'Find a card', end: true },
  { to: '/vendors', label: 'Vendors' },
]

export default function Layout() {
  const { vendor } = useAuth()
  const location = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    setOpen(false)
  }, [location])

  const links = [...LINKS, { to: '/sell', label: vendor ? 'My store' : 'For vendors' }]
  const linkClass = ({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-ink-800 text-white' : 'text-slate-300 hover:text-white'}`

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-ink-700 bg-ink-950/85 backdrop-blur-lg">
        <nav className="page flex h-16 items-center justify-between gap-4">
          <Link to="/" aria-label="Card Lookup home"><Logo /></Link>
          <ul className="hidden items-center gap-1 sm:flex">
            {links.map((l) => (
              <li key={l.to}><NavLink to={l.to} end={l.end} className={linkClass}>{l.label}</NavLink></li>
            ))}
          </ul>
          <button className="btn-ghost px-3 sm:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </nav>
        {open && (
          <ul className="page space-y-1 border-t border-ink-700 pb-3 pt-2 sm:hidden">
            {links.map((l) => (
              <li key={l.to}><NavLink to={l.to} end={l.end} className={(s) => `block ${linkClass(s)}`}>{l.label}</NavLink></li>
            ))}
          </ul>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-16 border-t border-ink-700 py-6 text-center text-xs text-slate-500">
        <p className="page">
          Card data and images from the Pokémon TCG API. Market prices are TCGplayer market prices. Pokémon card names and images are © The Pokémon
          Company. Card Lookup only lists cards: buyers deal with vendors directly.
        </p>
      </footer>
    </div>
  )
}
