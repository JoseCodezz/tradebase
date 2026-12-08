import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarCheck, Columns3, Home, LogOut, Plus, Users, ListChecks, HardHat, Search } from 'lucide-react'
import { useStore, todayISO } from './lib/store'
import { api, DEMO } from './lib/api'
import LeadDrawer from './components/LeadDrawer'
import AddLead from './components/AddLead'

export const initials = (name: string) => name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase()

export default function Layout() {
  const { org, me, orgs, switchOrg, followups, leads, ready } = useStore()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const leadId = params.get('lead')
  const crew = me?.role === 'crew'
  const due = followups.filter(f => !f.done_at && !f.skipped && f.due_on <= todayISO()).length
  const close = () => { params.delete('lead'); setParams(params) }
  const openLead = (id: string) => { params.set('lead', id); setParams(params) }

  // desktop header search: type a name, phone or address
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const needle = q.trim().toLowerCase()
  const digits = needle.replace(/\D/g, '')
  const hits = needle ? leads.filter(l =>
    l.customer_name.toLowerCase().includes(needle) ||
    (l.address ?? '').toLowerCase().includes(needle) ||
    (l.city ?? '').toLowerCase().includes(needle) ||
    (digits.length >= 3 && (l.phone ?? '').replace(/\D/g, '').includes(digits))
  ).slice(0, 6) : []
  const endSearch = () => { setSearching(false); setQ('') }
  useEffect(() => { if (searching) box.current?.focus() }, [searching])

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

        {/* computers: plain header links */}
        <nav className="hnav" aria-label="Main">
          {crew ? <NavLink to="/" end>My jobs</NavLink> : (
            <>
              <NavLink to="/" end>Today{due > 0 && <em className="badge">{due}</em>}</NavLink>
              <NavLink to="/pipeline">Pipeline</NavLink>
              <NavLink to="/leads">Leads</NavLink>
              <NavLink to="/team">Team</NavLink>
            </>
          )}
        </nav>

        <div className="top-me">
          {!crew && (
            <div className="hsearch">
              {searching ? (
                <>
                  <span className="hsearch-box"><Search size={16} />
                    <input ref={box} value={q} placeholder="Name, phone or address" onChange={e => setQ(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Escape') endSearch()
                        if (e.key === 'Enter' && hits[0]) { openLead(hits[0].id); endSearch() }
                      }}
                      onBlur={() => setTimeout(endSearch, 150)} />
                  </span>
                  {needle && (
                    <div className="hsearch-results">
                      {hits.length === 0 ? <div className="empty small">No matches.</div> : hits.map(l => (
                        <button key={l.id} onMouseDown={e => e.preventDefault()} onClick={() => { openLead(l.id); endSearch() }}>
                          <b>{l.customer_name}</b><span>{[l.address, l.city].filter(Boolean).join(', ') || l.phone}</span>
                        </button>
                      ))}
                      <button className="all" onMouseDown={e => e.preventDefault()} onClick={() => { nav('/leads?q=' + encodeURIComponent(q.trim())); endSearch() }}>See all results in Leads</button>
                    </div>
                  )}
                </>
              ) : <button className="pbtn line hdesk" onClick={() => setSearching(true)}><Search size={16} />Search</button>}
            </div>
          )}
          {!crew && <button className="pbtn black hdesk" onClick={() => setAdding(true)}><Plus size={17} />Add lead</button>}
          <span className="avatar" title={`${me?.display_name} · ${me?.role}`}>{initials(me?.display_name ?? '?')}</span>
          <button className="icon-btn" onClick={() => api.signOut()} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
        </div>
      </header>

      {/* phones and tablets: floating pill at the bottom */}
      {!crew && <nav className="fnav" aria-label="Main">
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
        {!crew && <button className="fnav-add" onClick={() => setAdding(true)} aria-label="Add lead"><Plus size={22} /></button>}
      </nav>}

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

      {leadId && !crew && <LeadDrawer id={leadId} onClose={close} />}
      {adding && <AddLead onClose={() => setAdding(false)} />}
    </div>
  )
}
