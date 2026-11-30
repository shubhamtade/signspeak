import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Bot, Camera, Hand, HandHeart, Home, Menu, MessagesSquare, Settings, Target, Type, X,
} from 'lucide-react'
import { api } from '../lib/api'
import { useSettings } from '../context/SettingsContext'
import { t } from '../lib/i18n'
import { useToast } from './ui'

const NAV = [
  ['/', 'home', Home],
  ['/setup', 'setup', Camera],
  ['/spell', 'spell', Type],
  ['/signs', 'signs', Hand],
  ['/talk', 'talk', MessagesSquare],
  ['/practice', 'practice', Target],
  ['/contribute', 'contribute', HandHeart],
  ['/assistant', 'assistant', Bot],
  ['/settings', 'settings', Settings],
]

export default function Layout() {
  const [open, setOpen] = useState(false)
  const [health, setHealth] = useState(null)
  const { settings } = useSettings()
  const L = settings.uiLang
  const { toast } = useToast()
  const location = useLocation()
  const wasUp = useRef(null)

  useEffect(() => {
    const note = (up) => {
      if (wasUp.current !== null && wasUp.current !== up) {
        toast(up ? 'Backend reconnected.' : 'Backend went offline. Recognition keeps working with cached models.', up ? 'success' : 'warn')
      }
      wasUp.current = up
    }
    const check = () => api.get('/health').then((h) => { setHealth(h); note(true) }).catch(() => { setHealth(null); note(false) })
    check()
    const id = setInterval(check, 30000)
    return () => clearInterval(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const link = ({ isActive }) =>
    `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 ${
      isActive
        ? 'bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-md shadow-brand-600/25'
        : 'text-slate-700 hover:translate-x-0.5 hover:bg-slate-100'
    }`

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <span className="bg-gradient-to-r from-brand-600 to-violet-600 bg-clip-text text-lg font-bold text-transparent"><span aria-hidden>🤟</span> SignSpeak</span>
        <button onClick={() => setOpen(!open)} aria-label="Toggle menu" className="rounded-lg p-2 hover:bg-slate-100">
          {open ? <X /> : <Menu />}
        </button>
      </header>
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-200 bg-white p-4 transition lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-6 hidden items-center gap-2 px-2 lg:flex">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-xl shadow-md shadow-brand-600/30" aria-hidden>🤟</span>
          <div>
            <div className="bg-gradient-to-r from-brand-700 to-violet-600 bg-clip-text text-lg font-bold leading-tight text-transparent">SignSpeak</div>
            <div className="text-xs text-slate-500">ISL recognition aid</div>
          </div>
        </div>
        <nav className="space-y-1" aria-label="Main">
          {NAV.map(([to, key, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={link} onClick={() => setOpen(false)}>
              <Icon className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" aria-hidden />
              {t(L, `nav.${key}`)}
            </NavLink>
          ))}
        </nav>
        <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 ring-1 ring-slate-200">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${health?.mongo === 'ok' ? 'anim-live bg-emerald-500' : 'bg-red-500'}`} />
            API {health ? (health.mongo === 'ok' ? 'connected' : 'DB error') : 'offline'}
          </div>
          {health && (
            <div className="mt-1 truncate" title={health.llm_model}>
              LLM: {health.llm_provider} · {health.llm_model}
            </div>
          )}
          <div className="mt-1 text-slate-400">Video never leaves this device.</div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}
      <main className="px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <div key={location.pathname} className="page-enter"><Outlet /></div>
        </div>
      </main>
    </div>
  )
}
