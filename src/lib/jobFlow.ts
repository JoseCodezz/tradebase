// The job checklist: which steps each phase asks for, and how a lead moves
// through them. Kept as config (not hard-coded in screens) so it can become
// editable per company later.
import type { Assignment, JobCost, JobStep, Lead, Payment, Stage } from './types'
import { SALES_STAGES } from './types'

export type PhaseId = 'sales' | 'sold' | 'permit' | 'prep' | 'build' | 'close'

export const PHASES: { id: PhaseId; label: string; short: string }[] = [
  { id: 'sales', label: 'Sales', short: 'Sales' },
  { id: 'sold', label: 'Sold', short: 'Sold' },
  { id: 'permit', label: 'Permit', short: 'Permit' },
  { id: 'prep', label: 'Prep', short: 'Prep' },
  { id: 'build', label: 'Build', short: 'Build' },
  { id: 'close', label: 'Close out', short: 'Close' },
]

export interface StepDef {
  key: string
  phase: PhaseId
  label: string
  hint?: string           // what to write in the note, shown as a placeholder
  stage?: Stage           // ticking it moves the lead forward to this stage
  crew?: boolean          // crew can see and tick it
}

export const STEPS: StepDef[] = [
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
]

// finishing the last step of a phase moves the lead to this stage
export const PHASE_DONE_STAGE: Partial<Record<PhaseId, Stage>> = {
  prep: 'scheduled',
  build: 'completed',
  close: 'paid',
}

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
    if (d.key === 'scope') return !!lead.scope_of_work
    if (d.key === 'crew') return crew.length > 0
    if (d.key === 'final_payment') return price > 0 && paid >= price
    if (d.key === 'crew_paid') return crew.length > 0 && crew.every(a => a.paid_out)
    return false
  }
  return STEPS.filter(d => !phase || d.phase === phase).map(d => {
    const row = rows.get(d.key)
    const a = auto(d)
    return { ...d, row, note: row?.note ?? null, auto: a && !row?.done_at, done: !!row?.done_at || a }
  })
}

export function currentPhase(ctx: JobContext): PhaseId {
  const s = ctx.lead.stage
  if (SALES_STAGES.includes(s) || s === 'lost') return 'sales'
  if (s === 'sold') {
    for (const p of ['sold', 'permit', 'prep'] as PhaseId[]) {
      if (stepStates(ctx, p).some(x => !x.done)) return p
    }
    return 'build'
  }
  if (s === 'scheduled' || s === 'in_progress') return 'build'
  return 'close'
}

export const phaseIndex = (p: PhaseId) => PHASES.findIndex(x => x.id === p)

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
