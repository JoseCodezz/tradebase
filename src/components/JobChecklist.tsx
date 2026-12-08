import { useState } from 'react'
import { Check, Lock, PencilLine } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Lead, Stage } from '../lib/types'
import {
  currentPhase, flowFor, isAhead, stepStates,
  type JobContext, type PhaseId, type StepState,
} from '../lib/jobFlow'

export function useJob(lead: Lead): JobContext {
  const { steps, payments, assignments } = useStore()
  return { lead, steps, payments, assignments }
}

// Tick or untick a step. Ticking can move the lead forward: some steps carry a
// stage (e.g. "Customer signed" → Sold), and finishing a phase does too.
export function useSetStep(lead: Lead) {
  const { org, steps, payments, assignments, refresh } = useStore()
  return async (step: StepState, done: boolean) => {
    await api.setStep(org!.id, lead.id, step.key, { done })
    if (done) {
      let target: Stage | undefined = step.stage && isAhead(step.stage, lead.stage) ? step.stage : undefined
      const after = [...steps.filter(s => !(s.lead_id === lead.id && s.step_key === step.key)),
        { id: 'tmp', org_id: org!.id, lead_id: lead.id, step_key: step.key, done_at: new Date().toISOString(), done_by: null, note: step.note }]
      const phaseDone = stepStates({ lead, steps: after, payments, assignments }, step.phase).every(s => s.done)
      const ps = flowFor(lead).phases.find(p => p.id === step.phase)?.done
      if (phaseDone && ps && isAhead(ps, target ?? lead.stage)) target = ps
      if (target) await api.updateLead(lead.id, { stage: target })
    }
    await refresh()
  }
}

const AUTO_WHY: Record<string, string> = {
  deposit: 'From a payment under Money',
  scope: 'Scope is written under Crew',
  crew: 'Crew is assigned under Crew',
  final_payment: 'Paid in full under Money',
  crew_paid: 'Marked paid under Crew',
}

export default function JobChecklist({ lead, crewView }: { lead: Lead; crewView: boolean }) {
  const ctx = useJob(lead)
  const { phases } = flowFor(lead)
  const cur = currentPhase(ctx)
  const [picked, setPicked] = useState<PhaseId | null>(null)
  // if the job type changes, a picked phase from the old flow no longer exists
  const view = picked && phases.some(p => p.id === picked) ? picked : cur
  const setView = setPicked
  const idx = (id: PhaseId) => phases.findIndex(p => p.id === id)
  const vi = idx(view), ci = idx(cur)
  const shown = phases.filter(p => !crewView || stepStates(ctx, p.id).some(s => s.crew))
  const list = stepStates(ctx, view).filter(s => !crewView || s.crew)
  const done = list.filter(s => s.done).length
  const upcoming = phases[ci + 1]
  const locked = vi > ci

  return (
    <div className="jcols">
      <div className="panel">
        <div className="phase-chips">
          {shown.map(p => {
            const i = idx(p.id)
            return (
              <button key={p.id} className={(p.id === view ? 'on ' : '') + (i < ci ? 'done' : i > ci ? 'later' : 'now')} onClick={() => setView(p.id)}>
                {i < ci ? <Check size={13} /> : i > ci ? <Lock size={12} /> : null}{p.label}
              </button>
            )
          })}
        </div>
        <div className="section-title" style={{ marginTop: 14 }}>
          <h2>{phases[vi].label} checklist</h2>
          <span className={'pill ' + (done === list.length ? 'green' : locked ? '' : 'blue')}>{locked ? 'Not yet' : `${done} of ${list.length}`}</span>
        </div>
        {phases[vi].unlockNote && !locked && <div className="unlock-note"><Check size={14} />{phases[vi].unlockNote}</div>}
        {locked && <div className="small muted" style={{ margin: '2px 0 6px' }}>Opens after {phases[vi - 1].label.toLowerCase()} is finished. Here's what it will ask for:</div>}
        {list.length === 0 && <div className="empty small">Nothing for the crew in this phase.</div>}
        {list.map(s => <StepRow key={s.key} lead={lead} s={s} locked={locked} />)}
      </div>

      {upcoming && !crewView && (
        <div className="panel">
          <div className="section-title"><h2>Unlocks next: {upcoming.label}</h2></div>
          {stepStates(ctx, upcoming.id).map(s => (
            <div key={s.key} className="jstep lock"><span className="jtick" /><div className="grow">{s.label}</div></div>
          ))}
        </div>
      )}
    </div>
  )
}

function StepRow({ lead, s, locked }: { lead: Lead; s: StepState; locked: boolean }) {
  const { org, refresh } = useStore()
  const setStep = useSetStep(lead)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(s.note ?? '')
  const [busy, setBusy] = useState(false)

  if (locked) return <div className="jstep lock"><span className="jtick" /><div className="grow">{s.label}</div></div>

  async function tick() {
    if (s.auto || busy) return
    setBusy(true)
    try { await setStep(s, !s.done) } finally { setBusy(false) }
  }
  async function saveNote() {
    await api.setStep(org!.id, lead.id, s.key, { note: note.trim() || null })
    setEditing(false); await refresh()
  }

  return (
    <div className={'jstep' + (s.done ? ' done' : '')}>
      <button className="jtick" onClick={tick} disabled={s.auto} aria-label={s.done ? 'Mark not done' : 'Mark done'} title={s.auto ? AUTO_WHY[s.key] ?? 'Already past this step' : undefined}>
        <Check size={14} />
      </button>
      <div className="grow">
        <div className="jlabel">{s.label}</div>
        {editing ? (
          <div className="row" style={{ marginTop: 6 }}>
            <input className="input" autoFocus value={note} placeholder={s.hint ?? 'Add a note'} onChange={e => setNote(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') saveNote(); if (e.key === 'Escape') setEditing(false) }} />
            <button className="btn sm primary" onClick={saveNote}>Save</button>
          </div>
        ) : (
          <button className="jnote" onClick={() => setEditing(true)}>
            {s.note ? s.note : s.auto ? (AUTO_WHY[s.key] ?? 'Done') : <><PencilLine size={12} />{s.hint ?? 'Add a note'}</>}
          </button>
        )}
      </div>
    </div>
  )
}
