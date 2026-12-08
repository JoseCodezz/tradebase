import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Clock, Phone } from 'lucide-react'
import { useStore, money, todayISO } from '../lib/store'
import { api } from '../lib/api'
import { dueLabel, OUTCOMES } from '../components/FollowupItem'
import { WON_STAGES, stageLabel } from '../lib/types'
import { onLead, repNames, shareOf } from '../lib/credit'
import { MyRank } from '../components/Leaderboard'

export default function Today() {
  const { me, leads, followups, payments, members, splits, memberName, refresh } = useStore()
  const [params, setParams] = useSearchParams()
  const [rep, setRep] = useState<string>(me?.role === 'rep' ? me.user_id : 'all')
  const [curId, setCurId] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [anim, setAnim] = useState('')
  const busy = useRef(false)
  const t = todayISO()
  const open = (id: string) => { params.set('lead', id); setParams(params) }
  const leadById = useMemo(() => new Map(leads.map(l => [l.id, l])), [leads])

  const mine = (uid: string | null) => rep === 'all' || uid === rep
  const dueNow = followups
    .filter(f => !f.done_at && !f.skipped && f.due_on <= t && mine(f.assigned_to) && leadById.has(f.lead_id))
    .sort((a, b) => a.due_on.localeCompare(b.due_on))
  const doneToday = followups.filter(f => f.done_at?.slice(0, 10) === t && mine(f.assigned_to)).length
  const overdue = dueNow.filter(f => f.due_on < t).length
  const onIt = (l: (typeof leads)[number]) => rep === 'all' || onLead(l, splits, rep)
  const share = (l: (typeof leads)[number]) => rep === 'all' ? 1 : shareOf(l, splits, rep)
  const newToday = leads.filter(l => l.created_at.slice(0, 10) === t && onIt(l))
  const appts = leads
    .filter(l => l.appointment_at && l.appointment_at.slice(0, 10) === t && onIt(l))
    .sort((a, b) => a.appointment_at!.localeCompare(b.appointment_at!))
  const month = t.slice(0, 7)
  const soldMonth = leads.filter(l => WON_STAGES.includes(l.stage) && l.sold_at?.slice(0, 7) === month && onIt(l))
  const cashMonth = payments.filter(p => p.received_on.slice(0, 7) === month && leadById.has(p.lead_id) && onIt(leadById.get(p.lead_id)!))

  // who is behind on follow-ups (for the office to nudge)
  const behind = members.filter(m => m.role !== 'crew').map(m => ({
    m, n: followups.filter(f => !f.done_at && !f.skipped && f.due_on < t && f.assigned_to === m.user_id).length,
  })).filter(x => x.n > 0).sort((a, b) => b.n - a.n)

  // the next-up call: one at a time
  const idx = Math.max(0, dueNow.findIndex(f => f.id === curId))
  const cur = dueNow[idx]
  const curLead = cur ? leadById.get(cur.lead_id) : undefined

  function swap(to: string | null) {
    setAnim('out')
    setTimeout(() => { setCurId(to); setAsking(false); setAnim('in'); requestAnimationFrame(() => requestAnimationFrame(() => setAnim(''))) }, 260)
  }
  const step = (d: number) => dueNow.length > 1 && swap(dueNow[(idx + d + dueNow.length) % dueNow.length].id)

  async function finish(outcome: string) {
    if (!cur || busy.current) return
    busy.current = true
    const next = dueNow.length > 1 ? dueNow[(idx + 1) % dueNow.length].id : null
    setAnim('out')
    try {
      await api.completeFollowup(cur.id, outcome)
      await refresh()
    } finally {
      busy.current = false
      setCurId(next); setAsking(false); setAnim('in')
      requestAnimationFrame(() => requestAnimationFrame(() => setAnim('')))
    }
  }

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const lateText = (due: string) => { const d = dueLabel(due); return d.cls === 'red' ? d.text.replace('Overdue ', '') + ' late' : 'Due today' }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{greet}, {me?.display_name.split(' ')[0]}.</h1>
          <p>{dueNow.length === 0 ? 'Nobody left to call today.' : `${dueNow.length} ${dueNow.length === 1 ? 'person' : 'people'} to reach today.${overdue ? ' Start with the late ones.' : ''}`}</p>
        </div>
        <select className="input" style={{ width: 'auto' }} value={rep} onChange={e => { setRep(e.target.value); setCurId(null) }} aria-label="Whose follow-ups">
          <option value="all">Everyone</option>
          {members.filter(m => m.role !== 'crew').map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </select>
      </div>

      <section className="focus">
        <div className={'focus-slot ' + anim}>
          {cur && curLead ? (
            <>
              <span className="focus-tag"><Clock size={15} /><b>{lateText(cur.due_on)}</b> · {cur.label}</span>
              <h2 className="focus-name">{curLead.customer_name}</h2>
              <p className="focus-sub">{[curLead.job_type, [curLead.address, curLead.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}{rep === 'all' && cur.assigned_to ? ` · ${memberName(cur.assigned_to)}` : ''}</p>
              {asking ? (
                <div className="focus-btns outcomes">
                  <span className="focus-ask">How did it go?</span>
                  {OUTCOMES.map(o => <button key={o} className="pbtn white" onClick={() => finish(o)}>{o}</button>)}
                  <button className="pbtn clear" onClick={() => setAsking(false)}>Cancel</button>
                </div>
              ) : (
                <div className="focus-btns">
                  {curLead.phone
                    ? <a className="pbtn black call" href={`tel:${curLead.phone}`}><Phone size={17} />Call {curLead.phone}</a>
                    : <span className="pbtn black call off"><Phone size={17} />No phone on file</span>}
                  <button className="pbtn white" onClick={() => setAsking(true)}><Check size={17} />Mark done</button>
                  <button className="pbtn white" onClick={() => open(curLead.id)}>Open</button>
                </div>
              )}
            </>
          ) : (
            <>
              <span className="focus-tag"><Check size={15} /><b>All caught up</b></span>
              <h2 className="focus-name">Nice work.</h2>
              <p className="focus-sub">{doneToday ? `${doneToday} follow-up${doneToday === 1 ? '' : 's'} done today.` : 'Nothing is due right now.'}</p>
            </>
          )}
        </div>
        <div className="focus-count">
          <div><b>{cur ? idx + 1 : doneToday}</b><span>{cur ? ` of ${dueNow.length} calls` : ' done today'}</span></div>
          {dueNow.length > 1 && (
            <div className="focus-nav">
              <button onClick={() => step(-1)} aria-label="Previous call"><ChevronLeft size={18} /></button>
              <button onClick={() => step(1)} aria-label="Next call"><ChevronRight size={18} /></button>
            </div>
          )}
        </div>
      </section>

      <div className="kpis">
        <div className="tile"><span>New leads today</span><b>{newToday.length}</b><small>{newToday.filter(l => l.stage === 'new').length} need a first call</small></div>
        <div className="tile"><span>Late</span><b className={overdue ? 'red' : ''}>{overdue}</b><small>{doneToday} done today</small></div>
        <div className="tile"><span>Sold this month</span><b>{money(soldMonth.reduce((s, l) => s + (l.sold_value ?? 0) * share(l), 0))}</b><small>{soldMonth.length} jobs</small></div>
        <div className="tile"><span>Collected</span><b>{money(cashMonth.reduce((s, p) => s + p.amount * share(leadById.get(p.lead_id)!), 0))}</b><small>{cashMonth.length} payments this month</small></div>
      </div>

      <MyRank />

      <div className="two-col">
        <div className="panel">
          <div className="section-title"><h2>Today's calls</h2><span className="small muted">{dueNow.length} to do</span></div>
          {dueNow.length === 0 ? <div className="empty">All caught up. Nice.</div> : dueNow.map((f, i) => {
            const l = leadById.get(f.lead_id)!
            const late = f.due_on < t
            return (
              <button key={f.id} className={'q-item' + (i === idx ? ' current' : '')} onClick={() => { swap(f.id); scrollTo({ top: 0, behavior: 'smooth' }) }}>
                <span className="q-num">{i + 1}</span>
                <span className="grow"><span className="q-who">{l.customer_name}</span><span className="q-sub">{f.label}{rep === 'all' && f.assigned_to ? ` · ${memberName(f.assigned_to)}` : ''}</span></span>
                {late && <span className="q-late">{lateText(f.due_on)}</span>}
              </button>
            )
          })}
        </div>

        <div className="stack" style={{ gap: 14 }}>
          <div className="panel">
            <div className="section-title"><h2>Appointments</h2></div>
            {appts.length === 0 ? <div className="empty small">No appointments today.</div> : appts.map(l => (
              <button key={l.id} className="q-item" onClick={() => open(l.id)}>
                <span className="q-time">{new Date(l.appointment_at!).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
                <span className="grow"><span className="q-who">{l.customer_name}</span><span className="q-sub">{[l.address, l.city].filter(Boolean).join(', ')} · {repNames(l, splits, memberName)}</span></span>
              </button>
            ))}
          </div>

          {rep === 'all' && (
            <div className="panel">
              <div className="section-title"><h2>Who's behind</h2></div>
              {behind.length === 0 ? <div className="empty small">Nobody has overdue follow-ups.</div> : behind.map(({ m, n }) => (
                <div key={m.user_id} className="q-item static">
                  <span className="grow q-who">{m.display_name}</span>
                  <span className="q-late">{n} late</span>
                  <button className="pbtn line sm" onClick={() => { setRep(m.user_id); setCurId(null) }}>View</button>
                </div>
              ))}
            </div>
          )}

          <div className="panel">
            <div className="section-title"><h2>New today</h2></div>
            {newToday.length === 0 ? <div className="empty small">No new leads yet today.</div> : newToday.map(l => (
              <button key={l.id} className="q-item" onClick={() => open(l.id)}>
                <span className="grow"><span className="q-who">{l.customer_name}</span><span className="q-sub">{l.source ?? 'Unknown source'} · {repNames(l, splits, memberName)}</span></span>
                <span className={'pill ' + (l.stage === 'new' ? 'red' : 'green')}>{stageLabel(l.stage)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
