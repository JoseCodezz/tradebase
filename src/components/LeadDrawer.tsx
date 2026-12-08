import { useEffect, useState } from 'react'
import { AlertTriangle, Camera, Check, Hammer, MapPin, Phone, X, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { useStore, money, todayISO } from '../lib/store'
import { STAGES, type Activity, type Lead, type Photo, type Stage } from '../lib/types'
import { currentPhase, flowFor, nextStep, phaseIndex } from '../lib/jobFlow'
import FollowupItem from './FollowupItem'
import { JOB_TYPES, SOURCES } from './AddLead'
import LostReason from './LostReason'
import JobChecklist, { useJob, useSetStep } from './JobChecklist'
import JobMoney from './JobMoney'
import RepSplit from './RepSplit'

type Tab = 'checklist' | 'money' | 'customer' | 'followups' | 'notes' | 'photos' | 'crew'

// The job box: everything about one lead in one place. The blue header always
// shows the one next step; the tabs hold the details.
export default function LeadDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { leads, me, can, refresh } = useStore()
  const lead = leads.find(l => l.id === id)
  const crew = me?.role === 'crew'
  const [tab, setTab] = useState<Tab>('checklist')
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [onClose])

  if (!lead) return null
  const tabs: [Tab, string][] = crew
    ? [['checklist', 'Checklist'], ['crew', 'Scope of work'], ['photos', 'Photos']]
    : [['checklist', 'Checklist'], ['money', 'Money'], ['customer', 'Customer'], ['followups', 'Follow-ups'], ['notes', 'Notes'], ['photos', 'Photos'], ['crew', 'Crew']]

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label={lead.customer_name}>
        <JobHero lead={lead} crew={crew} onClose={onClose}
          del={can('owner', 'office') ? (confirmDel ? (
            <span className="jdel">Delete for good?
              <button className="pbtn white sm" onClick={async () => { await api.deleteLead(lead.id); onClose(); await refresh() }}>Delete</button>
              <button className="pbtn clear sm" onClick={() => setConfirmDel(false)}>Keep</button>
            </span>
          ) : <button className="jicon" title="Delete lead" aria-label="Delete lead" onClick={() => setConfirmDel(true)}><Trash2 size={16} /></button>) : null} />

        <div className="jtabs" role="tablist">
          {tabs.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
        </div>

        <div className="sheet-body">
          {tab === 'checklist' && <JobChecklist lead={lead} crewView={crew} />}
          {tab === 'money' && <JobMoney lead={lead} />}
          {tab === 'customer' && <Overview lead={lead} />}
          {tab === 'followups' && <Followups lead={lead} />}
          {tab === 'notes' && <Notes lead={lead} />}
          {tab === 'photos' && <Photos lead={lead} />}
          {tab === 'crew' && <Crew lead={lead} />}
        </div>
      </div>
    </div>
  )
}

function JobHero({ lead, crew, onClose, del }: { lead: Lead; crew: boolean; onClose: () => void; del: React.ReactNode }) {
  const ctx = useJob(lead)
  const setStep = useSetStep(lead)
  const { phases } = flowFor(lead)
  const phase = currentPhase(ctx)
  const pi = phaseIndex(lead, phase)
  const cols = { gridTemplateColumns: `repeat(${phases.length}, 1fr)` }
  const nx = nextStep(ctx, crew)
  const [anim, setAnim] = useState('')
  const [busy, setBusy] = useState(false)
  const place = [lead.address, lead.city].filter(Boolean).join(', ')

  async function done() {
    if (!nx || busy) return
    setBusy(true); setAnim('out')
    try { await setStep(nx, true) } finally {
      setBusy(false); setAnim('in')
      requestAnimationFrame(() => requestAnimationFrame(() => setAnim('')))
    }
  }

  return (
    <section className="jhero">
      <div className="jhero-bar">
        <span className="jtag"><Hammer size={14} />{lead.stage === 'lost' ? 'Lost' : phases[pi].label} · {lead.job_type}</span>
        <div className="row" style={{ gap: 6 }}>
          {del}
          <button className="jicon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
      </div>
      <div className="jhero-grid">
        <div style={{ minWidth: 0 }}>
          <h1 className="jname">{lead.customer_name}</h1>
          <div className="jsub">
            {place && <a href={`https://maps.google.com/?q=${encodeURIComponent(place)}`} target="_blank" rel="noreferrer"><MapPin size={15} />{place}</a>}
            {!crew && lead.phone && <a href={`tel:${lead.phone}`}><Phone size={15} />{lead.phone}</a>}
          </div>
          <div className="jsegs" style={cols}>{phases.map((p, i) => <span key={p.id} className={i < pi ? 'd' : i === pi ? 'c' : ''} />)}</div>
          <div className="jsegl" style={cols}>{phases.map(p => <span key={p.id}>{p.short}</span>)}</div>
        </div>
        <div className={'jnext ' + anim}>
          {lead.stage === 'lost' ? (
            <><div className="k">Marked lost</div><h2>{lead.lost_reason || 'No reason given'}</h2><div className="det">Move it back to a sales stage under Customer to reopen it.</div></>
          ) : nx ? (
            <>
              <div className="k">Next step</div>
              <h2>{nx.label}</h2>
              <div className="det">{nx.note || nx.hint || 'Tap Done when it’s handled.'}</div>
              <div className="jnext-btns">
                <button className="pbtn black" onClick={done} disabled={busy}><Check size={17} />Done</button>
                {!crew && lead.phone && <a className="pbtn line" href={`tel:${lead.phone}`}><Phone size={16} />Call</a>}
              </div>
            </>
          ) : (
            <><div className="k">{lead.stage === 'paid' ? 'Job closed' : 'All caught up'}</div><h2>{lead.stage === 'paid' ? 'Paid and wrapped up' : 'Nothing left in this phase'}</h2><div className="det">{crew ? 'Nothing for the crew right now.' : 'Everything on the checklist is done.'}</div></>
          )}
        </div>
      </div>
    </section>
  )
}

function Overview({ lead }: { lead: Lead }) {
  const { members, refresh } = useStore()
  const [f, setF] = useState(lead)
  const [saved, setSaved] = useState(false)
  useEffect(() => setF(lead), [lead])
  const set = (k: keyof Lead) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setSaved(false) }
  const idx = STAGES.findIndex(s => s.id === lead.stage)

  const [losing, setLosing] = useState(false)
  async function changeStage(stage: Stage, lost_reason?: string) {
    if (stage === 'lost' && lost_reason === undefined) { setLosing(true); return }
    await api.updateLead(lead.id, stage === 'lost' ? { stage, lost_reason } : { stage }); await refresh()
  }

  async function save() {
    const num = (v: unknown) => v === '' || v == null ? null : Number(String(v).replace(/[^0-9.]/g, ''))
    await api.updateLead(lead.id, {
      customer_name: f.customer_name, phone: f.phone || null, email: f.email || null,
      address: f.address || null, city: f.city || null, source: f.source, job_type: f.job_type,
      estimated_value: num(f.estimated_value), sold_value: num(f.sold_value),
      assigned_rep: f.assigned_rep || null, notes: f.notes || null,
      appointment_at: f.appointment_at ? new Date(f.appointment_at).toISOString() : null,
    })
    await refresh(); setSaved(true)
  }

  const localDT = (iso: string | null) => {
    if (!iso) return ''
    const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  }

  return (
    <>
      <div className="card pad stack">
        <div className="tiny">Stage</div>
        <div className="stage-steps">
          {STAGES.map((s, i) => (
            <button key={s.id} onClick={() => changeStage(s.id)}
              className={s.id === lead.stage ? 'on' : (lead.stage !== 'lost' && s.id !== 'lost' && i < idx ? 'done' : '')}>
              {s.label}
            </button>
          ))}
        </div>
        {lead.stage === 'lost' && lead.lost_reason && <div className="small muted">Lost because: {lead.lost_reason}</div>}
        {lead.stage === 'appointment' && !lead.appointment_at && <div className="pill amber">Set the appointment time below so it shows on Today.</div>}
        {lead.campaign && <div className="small muted">Came from the ad or campaign: <b style={{ color: 'var(--ink)' }}>{lead.campaign}</b></div>}
      </div>
      {losing && <LostReason name={lead.customer_name} onCancel={() => setLosing(false)} onConfirm={r => { setLosing(false); changeStage('lost', r) }} />}

      <div className="card pad stack">
        <div className="grid2">
          <label className="field">Customer name<input className="input" value={f.customer_name} onChange={set('customer_name')} /></label>
          <label className="field">Main rep (gets the follow-ups)
            <select className="input" value={f.assigned_rep ?? ''} onChange={set('assigned_rep')}>
              <option value="">Unassigned</option>
              {members.filter(m => m.role !== 'crew').map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
            </select>
          </label>
          <label className="field">Phone<input className="input" value={f.phone ?? ''} onChange={set('phone')} /></label>
          <label className="field">Email<input className="input" value={f.email ?? ''} onChange={set('email')} /></label>
          <label className="field">Street address<input className="input" value={f.address ?? ''} onChange={set('address')} /></label>
          <label className="field">City, state<input className="input" value={f.city ?? ''} onChange={set('city')} /></label>
          <label className="field">Job type<select className="input" value={f.job_type} onChange={set('job_type')}>{JOB_TYPES.map(j => <option key={j}>{j}</option>)}</select></label>
          <label className="field">Lead source<select className="input" value={f.source ?? ''} onChange={set('source')}>{SOURCES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className="field">Estimated value ($)<input className="input" value={f.estimated_value ?? ''} onChange={set('estimated_value')} /></label>
          <label className="field">Sold for ($)<input className="input" value={f.sold_value ?? ''} onChange={set('sold_value')} placeholder="When signed" /></label>
          <label className="field">Appointment<input className="input" type="datetime-local" value={localDT(f.appointment_at)} onChange={set('appointment_at')} /></label>
        </div>
        <RepSplit lead={lead} />
        <label className="field">Notes<textarea className="input" value={f.notes ?? ''} onChange={set('notes')} /></label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {saved && <span className="pill green">Saved</span>}
          <button className="btn primary" onClick={save}>Save changes</button>
        </div>
      </div>
    </>
  )
}

function Followups({ lead }: { lead: Lead }) {
  const { followups, org, refresh } = useStore()
  const [label, setLabel] = useState('')
  const [due, setDue] = useState(todayISO())
  const list = followups.filter(f => f.lead_id === lead.id).sort((a, b) => a.due_on.localeCompare(b.due_on))
  const done = list.filter(f => f.done_at).length

  async function add() {
    if (!label.trim()) return
    await api.addFollowup({ org_id: org!.id, lead_id: lead.id, label: label.trim(), due_on: due, assigned_to: lead.assigned_rep })
    setLabel(''); await refresh()
  }

  return (
    <>
      <div className="card pad">
        <div className="section-title"><h2>Follow-up checklist</h2><span className="small muted">{done} of {list.length} done</span></div>
        {list.length > 0 && <div className="progress" style={{ margin: '6px 0 10px' }}><div style={{ width: `${(done / list.length) * 100}%` }} /></div>}
        {list.length === 0 ? <div className="empty small">No follow-ups yet.</div> : list.map(f => <FollowupItem key={f.id} f={f} showLead={false} />)}
        <p className="small muted" style={{ marginBottom: 0 }}>
          Moving this lead to <b>Estimate sent</b> adds follow-ups on days {org?.followup_days.join(', ')}. They close out automatically once it's sold or lost.
        </p>
      </div>
      <div className="card pad stack">
        <div className="tiny">Add a follow-up</div>
        <div className="row wrap">
          <input className="input grow" placeholder="e.g. Send shingle color options" value={label} onChange={e => setLabel(e.target.value)} />
          <input className="input" type="date" style={{ width: 'auto' }} value={due} onChange={e => setDue(e.target.value)} />
          <button className="btn primary" onClick={add}>Add</button>
        </div>
      </div>
    </>
  )
}

function Notes({ lead }: { lead: Lead }) {
  const { org, memberName } = useStore()
  const [items, setItems] = useState<Activity[]>([])
  const [body, setBody] = useState('')
  const load = () => api.activities(lead.id).then(setItems)
  useEffect(() => { load() }, [lead.id, lead.stage]) // eslint-disable-line react-hooks/exhaustive-deps

  async function add() {
    if (!body.trim()) return
    await api.addNote(org!.id, lead.id, body.trim()); setBody(''); load()
  }
  return (
    <div className="card pad stack">
      <textarea className="input" placeholder="Add a note: what the homeowner said, objections, next steps…" value={body} onChange={e => setBody(e.target.value)} />
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn primary" onClick={add}>Add note</button></div>
      <div>
        {items.map(a => (
          <div key={a.id} className={'timeline-item ' + a.kind}>
            <span className="dot" />
            <div className="grow">
              <div style={a.kind === 'note' ? {} : { color: 'var(--muted)' }}>{a.body}</div>
              <div className="small muted">{a.author ? memberName(a.author) + ' · ' : ''}{new Date(a.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Photos({ lead }: { lead: Lead }) {
  const { org, memberName } = useStore()
  const [items, setItems] = useState<Photo[]>([])
  const [phase, setPhase] = useState('before')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const load = () => api.photos(lead.id).then(setItems)
  useEffect(() => { load() }, [lead.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(true); setErr('')
    try { for (const f of Array.from(files)) await api.uploadPhoto(org!.id, lead.id, f, phase, '') }
    catch (e) { setErr((e as Error).message) }
    setBusy(false); load()
  }

  return (
    <div className="card pad stack">
      <div className="row wrap">
        <select className="input" style={{ width: 'auto' }} value={phase} onChange={e => setPhase(e.target.value)}>
          <option value="before">Before</option><option value="damage">Damage</option>
          <option value="during">During work</option><option value="after">After / finished</option>
          <option value="document">Document (contract, permit) · office only</option>
        </select>
        <label className="btn primary" style={{ cursor: 'pointer' }}>
          <Camera size={16} />{busy ? 'Uploading…' : 'Add photos'}
          <input type="file" accept="image/*" multiple capture="environment" hidden onChange={e => upload(e.target.files)} />
        </label>
      </div>
      {err && <div className="error">{err}</div>}
      {items.length === 0 ? <div className="empty small">No photos yet. Reps and crew can both add photos from their phones.</div> : (
        <div className="photos">
          {items.map(p => (
            <figure key={p.id}>
              {p.url ? <a href={p.url} target="_blank"><img src={p.url} alt={p.caption ?? p.phase} /></a> : <div style={{ aspectRatio: '4/3' }} />}
              <figcaption><b style={{ textTransform: 'capitalize' }}>{p.phase}</b> · {memberName(p.uploaded_by)}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}

function Crew({ lead }: { lead: Lead }) {
  const { members, assignments, org, refresh, can, memberName } = useStore()
  const admin = can('owner', 'office')
  const staff = can('owner', 'office', 'rep')
  const crewMembers = members.filter(m => m.role === 'crew' || m.role === 'rep')
  const onJob = assignments.filter(a => a.lead_id === lead.id)
  const [scope, setScope] = useState(lead.scope_of_work ?? '')
  const [warn, setWarn] = useState(lead.scope_warnings ?? '')
  const [crewNotes, setCrewNotes] = useState(lead.crew_notes ?? '')
  const [who, setWho] = useState('')
  const [pay, setPay] = useState('')
  const [saved, setSaved] = useState(false)

  async function saveScope() {
    await api.updateLead(lead.id, { scope_of_work: scope || null, scope_warnings: warn || null, crew_notes: crewNotes || null })
    await refresh(); setSaved(true)
  }
  async function add() {
    if (!who) return
    await api.assign({ org_id: org!.id, lead_id: lead.id, user_id: who, pay_amount: pay ? Number(pay.replace(/[^0-9.]/g, '')) : null })
    setWho(''); setPay(''); await refresh()
  }

  return (
    <>
      {lead.scope_warnings && (
        <div className="warn-box"><AlertTriangle size={18} style={{ flexShrink: 0 }} /><div><b>Do not:</b> {lead.scope_warnings}</div></div>
      )}
      <div className="card pad stack">
        <div className="tiny">Scope of work</div>
        {staff ? (
          <>
            <textarea className="input" rows={4} value={scope} onChange={e => { setScope(e.target.value); setSaved(false) }} placeholder="Exactly what the crew is doing: tear-off, shingle line & color, ice & water, flashing, ridge vent…" />
            <div className="tiny">What the crew must NOT do</div>
            <textarea className="input" rows={2} value={warn} onChange={e => { setWarn(e.target.value); setSaved(false) }} placeholder="e.g. Don't strip the garage roof — not in contract" />
            <div className="tiny">Notes for the crew</div>
            <textarea className="input" rows={2} value={crewNotes} onChange={e => { setCrewNotes(e.target.value); setSaved(false) }} placeholder="Gate code, dog, where to park, when the homeowner is home…" />
            <div className="small muted">The crew sees the homeowner's name, the address, these three boxes and job photos. Nothing else.</div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>{saved && <span className="pill green">Saved</span>}<button className="btn primary" onClick={saveScope}>Save scope</button></div>
          </>
        ) : (
          <div style={{ whiteSpace: 'pre-wrap' }}>{lead.scope_of_work || 'No scope written yet — ask the office before starting.'}</div>
        )}
      </div>

      {staff && (
        <div className="card pad stack">
          <div className="tiny">Who's on this job</div>
          {onJob.length === 0 && <div className="small muted">Nobody assigned yet.</div>}
          {onJob.map(a => (
            <div key={a.user_id} className="fu-row">
              <div className="grow">{memberName(a.user_id)}<div className="small muted">Owed {money(a.pay_amount)}</div></div>
              {admin ? (
                <>
                  <button className={'btn sm ' + (a.paid_out ? 'soft' : '')} onClick={async () => { await api.setPaidOut(lead.id, a.user_id, !a.paid_out); refresh() }}>
                    {a.paid_out ? 'Paid out ✓' : 'Mark paid out'}
                  </button>
                  <button className="btn ghost sm" onClick={async () => { await api.unassign(lead.id, a.user_id); refresh() }}><X size={14} /></button>
                </>
              ) : <span className={'pill ' + (a.paid_out ? 'green' : '')}>{a.paid_out ? 'Paid out' : 'Not paid yet'}</span>}
            </div>
          ))}
          {admin && (
            <div className="row wrap">
              <select className="input grow" value={who} onChange={e => setWho(e.target.value)}>
                <option value="">Assign crew member…</option>
                {crewMembers.filter(m => !onJob.some(a => a.user_id === m.user_id)).map(m => <option key={m.user_id} value={m.user_id}>{m.display_name} ({m.role})</option>)}
              </select>
              <input className="input" style={{ width: 130 }} placeholder="Pay ($)" value={pay} onChange={e => setPay(e.target.value)} />
              <button className="btn primary" onClick={add}>Assign</button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
