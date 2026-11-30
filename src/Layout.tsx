import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { CalendarCheck, Columns3, Home, LogOut, Plus, Users, ListChecks, HardHat } from 'lucide-react'
import { useStore, todayISO } from './lib/store'
import { api, DEMO } from './lib/api'
import LeadDrawer from './components/LeadDrawer'
import AddLead from './components/AddLead'

export const initials = (name: string) => name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase()

export default function Layout() {
  const { org, me, orgs, switchOrg, followups, ready } = useStore()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const leadId = params.get('lead')
  const crew = me?.role === 'crew'
  const due = followups.filter(f => !f.done_at && !f.skipped && f.due_on <= todayISO()).length
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const close = () => { params.delete('lead'); setParams(params) }

  // floating pill nav: the dark highlight slides to the active tab
  const tabs = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const { pathname } = useLocation()
  const place = useCallback(() => {
    const a = tabs.current?.querySelector<HTMLElement>('a.active')
    const p = pill.current
    if (!p) return
    if (!a) { p.style.opacity = '0'; return }
    p.style.opacity = '1'
    p.style.width = a.offsetWidth + 'px'
    p.style.transform = `translateX(${a.offsetLeft}px)`
  }, [])
  useLayoutEffect(place, [pathname, crew, due, place])
  useEffect(() => {
    addEventListener('resize', place)
    document.fonts?.ready.then(place)
    return () => removeEventListener('resize', place)
  }, [place])

  return (
    <div className="shell">
      <header className="top">
        <div className="top-org">
          <span className="brand-mark"><Home size={16} /></span>
          {orgs.length > 1 ? (
            <select value={org?.id} onChange={e => switchOrg(e.target.value)} aria-label="Company">
              {orgs.map(o => <option key={o.org_id} value={o.org_id}>{o.organization.name}</option>)}
            </select>
          ) : <span className="org-name">{org?.name}</span>}
        </div>

        <nav className="fnav" aria-label="Main">
          <div className="fnav-tabs" ref={tabs}>
            <span className="fnav-pill" ref={pill} />
            {crew ? (
              <NavLink to="/" end><HardHat size={20} /><span>My jobs</span></NavLink>
            ) : (
              <>
                <NavLink to="/" end><CalendarCheck size={20} /><span>Today</span>{due > 0 && <em className="badge">{due}</em>}</NavLink>
                <NavLink to="/pipeline"><Columns3 size={20} /><span>Pipeline</span></NavLink>
                <NavLink to="/leads"><ListChecks size={20} /><span>Leads</span></NavLink>
                <NavLink to="/team"><Users size={20} /><span>Team</span></NavLink>
              </>
            )}
          </div>
          {!crew && <button className="fnav-add" onClick={() => setAdding(true)} aria-label="Add lead"><Plus size={18} /><span>Add lead</span></button>}
        </nav>

        <div className="top-me">
          <span className="hide-sm muted">{date}</span>
          <span className="avatar" title={`${me?.display_name} · ${me?.role}`}>{initials(me?.display_name ?? '?')}</span>
          <button className="icon-btn" onClick={() => api.signOut()} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
        </div>
      </header>

      <div className="main">
        {DEMO && <div className="demo-banner">Demo mode — sample data stored only in this browser. Connect Supabase to go live.</div>}
        {ready ? <Outlet context={{ openAdd: () => setAdding(true) }} /> : (
          <div className="page">
            <div className="skeleton" style={{ width: 320, height: 38, marginBottom: 22 }} />
            <div className="skeleton" style={{ height: 260, borderRadius: 24, marginBottom: 14 }} />
            <div className="kpis">{[0, 1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 100 }} />)}</div>
          </div>
        )}
      </div>

      {leadId && <LeadDrawer id={leadId} onClose={close} />}
      {adding && <AddLead onClose={() => setAdding(false)} />}
    </div>
  )
}
