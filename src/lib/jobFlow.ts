// The job checklist: which phases and steps a job goes through, and how a lead
// moves through them. Each kind of work has its own flow (roofing, permanent
// lighting…). Kept as config, not in the screens, so flows can be edited per
// company later.
import type { Assignment, JobCost, JobStep, Lead, Payment, Stage } from './types'
import { SALES_STAGES } from './types'

export type PhaseId = string

export interface Phase {
  id: PhaseId
  label: string
  short: string
  /** once the lead reaches this stage, every earlier phase counts as behind it */
  from?: Stage
  /** finishing this phase's last step moves the lead to this stage */
  done?: Stage
  /** small note shown on the checklist when this phase opens */
  unlockNote?: string
}

export interface StepDef {
  key: string
  phase: PhaseId
  label: string
  hint?: string           // what to write in the note, shown as a placeholder
  stage?: Stage           // ticking it moves the lead forward to this stage
  crew?: boolean          // crew can see and tick it
}

export interface Flow { id: string; label: string; phases: Phase[]; steps: StepDef[] }

// Roofing, siding and everything else: sales → sold → permit → prep → build → close out
const ROOFING: Flow = {
  id: 'roofing',
  label: 'Roofing',
  phases: [
    { id: 'sales', label: 'Sales', short: 'Sales' },
    { id: 'sold', label: 'Sold', short: 'Sold' },
    { id: 'permit', label: 'Permit', short: 'Permit' },
    { id: 'prep', label: 'Prep', short: 'Prep', done: 'scheduled', unlockNote: 'Unlocked when the permit was approved' },
    { id: 'build', label: 'Build', short: 'Build', from: 'scheduled', done: 'completed' },
    { id: 'close', label: 'Close out', short: 'Close', from: 'completed', done: 'paid' },
  ],
  steps: [
    { key: 'contact', phase: 'sales', label: 'Reach the customer', stage: 'contacted' },
    { key: 'inspect', phase: 'sales', label: 'Inspect the roof and measure', stage: 'appointment' },
    { key: 'estimate', phase: 'sales', label: 'Send the estimate', stage: 'estimate_sent' },
    { key: 'signed', phase: 'sales', label: 'Customer signed', stage: 'sold' },

    { key: 'contract', phase: 'sold', label: 'Signed contract saved', hint: 'Add it under Photos as a Document (crew can’t see those)' },
    { key: 'deposit', phase: 'sold', label: 'Deposit collected', hint: 'Record it under Money' },
    { key: 'scope', phase: 'sold', label: 'Scope of work and do-not list written', hint: 'Write it under Crew' },
    { key: 'permit_applied', phase: 'sold', label: 'Apply for the permit', hint: 'Town, date applied' },

    { key: 'permit_approved', phase: 'permit', label: 'Permit approved', hint: 'Permit number' },

    { key: 'materials', phase: 'prep', label: 'Order materials', hint: 'Supplier, shingle line and color' },
    { key: 'dumpster', phase: 'prep', label: 'Order dumpster', hint: 'Company, size, drop-off day' },
    { key: 'crew', phase: 'prep', label: 'Schedule crew and start date', hint: 'Crew and start day' },
    { key: 'materials_delivered', phase: 'prep', label: 'Materials delivered', hint: 'Delivery day', crew: true },
    { key: 'dumpster_dropped', phase: 'prep', label: 'Dumpster dropped off', hint: 'Drop-off day', crew: true },

    { key: 'before_photos', phase: 'build', label: 'Before photos taken', hint: 'Add them under Photos', crew: true },
    { key: 'on_site', phase: 'build', label: 'Crew on site', stage: 'in_progress', crew: true },
    { key: 'finished', phase: 'build', label: 'Work finished and after photos taken', crew: true },

    { key: 'walkthrough', phase: 'close', label: 'Final walkthrough with the customer' },
    { key: 'dumpster_pickup', phase: 'close', label: 'Dumpster picked up', crew: true },
    { key: 'invoice', phase: 'close', label: 'Final invoice sent' },
    { key: 'final_payment', phase: 'close', label: 'Final payment collected', hint: 'Record it under Money' },
    { key: 'crew_paid', phase: 'close', label: 'Crew paid out', hint: 'Mark it under Crew' },
  ],
}

// Permanent lighting: no permit, materials or dumpster. Appointment and
// roofline measure → proposal → signed with 50% deposit → install date →
// install → collect the rest, pay the crew, thank-you + review, photos/videos.
const LIGHTING: Flow = {
  id: 'lighting',
  label: 'Permanent lighting',
  phases: [
    { id: 'sales', label: 'Sales', short: 'Sales' },
    { id: 'sold', label: 'Sold', short: 'Sold', done: 'scheduled' },
    { id: 'install', label: 'Install', short: 'Install', from: 'scheduled', done: 'completed' },
    { id: 'close', label: 'Close out', short: 'Close', from: 'completed', done: 'paid' },
  ],
  steps: [
    { key: 'lt_appointment', phase: 'sales', label: 'Do the appointment and measure the roofline', hint: 'Total feet of roofline', stage: 'appointment' },
    { key: 'lt_proposal', phase: 'sales', label: 'Send the proposal', stage: 'estimate_sent' },
    { key: 'signed', phase: 'sales', label: 'Customer signed', stage: 'sold' },

    { key: 'deposit_half', phase: 'sold', label: 'Collect the 50% deposit', hint: 'Record it under Money' },
    { key: 'lt_schedule', phase: 'sold', label: 'Schedule the installation date', hint: 'Install day and crew' },

    { key: 'lt_installed', phase: 'install', label: 'Lights installed and tested', stage: 'in_progress', crew: true },
    { key: 'lt_media', phase: 'install', label: 'Photos and videos of the finished job', hint: 'Add them under Photos, at night if you can', crew: true },

    { key: 'final_payment', phase: 'close', label: 'Collect the rest of the money', hint: 'Record it under Money' },
    { key: 'crew_paid', phase: 'close', label: 'Pay out the crew', hint: 'Mark it under Crew' },
    { key: 'lt_review', phase: 'close', label: 'Send a thank-you and ask for a review' },
  ],
}

export const FLOWS: Flow[] = [ROOFING, LIGHTING]
const BY_JOB_TYPE: Record<string, Flow> = { 'Permanent lighting': LIGHTING }

/** The flow a lead follows, based on its job type. */
export const flowFor = (lead: Lead): Flow => BY_JOB_TYPE[lead.job_type] ?? ROOFING

const ORDER: Stage[] = ['new', 'contacted', 'appointment', 'estimate_sent', 'sold', 'scheduled', 'in_progress', 'completed', 'paid']
export const stageRank = (s: Stage) => ORDER.indexOf(s)
export const isAhead = (target: Stage, current: Stage) => current !== 'lost' && stageRank(target) > stageRank(current)

export interface JobContext {
  lead: Lead
  steps: JobStep[]
  payments: Payment[]
  assignments: Assignment[]
}

export interface StepState extends StepDef {
  done: boolean
  auto: boolean           // done because of something else (stage, payment, scope…)
  note: string | null
  row?: JobStep
}

// A step counts as done when someone ticked it, or when the lead already shows it happened.
export function stepStates(ctx: JobContext, phase?: PhaseId): StepState[] {
  const { lead, steps, payments, assignments } = ctx
  const rows = new Map(steps.filter(s => s.lead_id === lead.id).map(s => [s.step_key, s]))
  const paid = payments.filter(p => p.lead_id === lead.id).reduce((s, p) => s + p.amount, 0)
  const price = jobPrice(lead)
  const crew = assignments.filter(a => a.lead_id === lead.id)
  const auto = (d: StepDef): boolean => {
    if (lead.stage === 'paid') return true
    if (d.stage && lead.stage !== 'lost' && stageRank(lead.stage) >= stageRank(d.stage)) return true
    if (d.key === 'deposit') return paid > 0
    if (d.key === 'deposit_half') return price > 0 && paid >= price * 0.5
    if (d.key === 'scope') return !!lead.scope_of_work
    if (d.key === 'crew') return crew.length > 0
    if (d.key === 'final_payment') return price > 0 && paid >= price
    if (d.key === 'crew_paid') return crew.length > 0 && crew.every(a => a.paid_out)
    return false
  }
  return flowFor(lead).steps.filter(d => !phase || d.phase === phase).map(d => {
    const row = rows.get(d.key)
    const a = auto(d)
    return { ...d, row, note: row?.note ?? null, auto: a && !row?.done_at, done: !!row?.done_at || a }
  })
}

export function currentPhase(ctx: JobContext): PhaseId {
  const { phases } = flowFor(ctx.lead)
  const s = ctx.lead.stage
  if (SALES_STAGES.includes(s) || s === 'lost') return phases[0].id
  if (s === 'paid') return phases[phases.length - 1].id
  // the stage says how far along the job is at least; from there, the first phase with work left
  let start = 1
  phases.forEach((p, i) => { if (p.from && stageRank(s) >= stageRank(p.from)) start = Math.max(start, i) })
  for (let i = start; i < phases.length; i++) {
    if (stepStates(ctx, phases[i].id).some(x => !x.done)) return phases[i].id
  }
  return phases[phases.length - 1].id
}

export const phaseIndex = (lead: Lead, p: PhaseId) => flowFor(lead).phases.findIndex(x => x.id === p)

export function nextStep(ctx: JobContext, crewOnly = false): StepState | undefined {
  return stepStates(ctx, currentPhase(ctx)).find(x => !x.done && (!crewOnly || x.crew))
}

export const jobPrice = (l: Lead) => l.sold_value ?? l.estimated_value ?? 0

// Money for one job: receipts + planned costs + crew pay from the Crew tab
export function jobMoney(lead: Lead, costs: JobCost[], payments: Payment[], assignments: Assignment[]) {
  const mine = costs.filter(c => c.lead_id === lead.id)
  const crew = assignments.filter(a => a.lead_id === lead.id && a.pay_amount)
  const spent = mine.filter(c => !c.planned).reduce((s, c) => s + c.amount, 0)
    + crew.filter(a => a.paid_out).reduce((s, a) => s + (a.pay_amount ?? 0), 0)
  const planned = mine.filter(c => c.planned).reduce((s, c) => s + c.amount, 0)
    + crew.filter(a => !a.paid_out).reduce((s, a) => s + (a.pay_amount ?? 0), 0)
  const price = jobPrice(lead)
  const collected = payments.filter(p => p.lead_id === lead.id).reduce((s, p) => s + p.amount, 0)
  return { price, spent, planned, net: price - spent - planned, collected, costs: mine, crew }
}
