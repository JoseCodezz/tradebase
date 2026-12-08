// Who gets credit for a lead. A job sold by two reps has split rows (shares add
// up to 100); otherwise the assigned rep gets all of it.
import type { Lead, LeadSplit } from './types'

export function repShares(lead: Lead, splits: LeadSplit[]): { uid: string | null; share: number }[] {
  const rows = splits.filter(s => s.lead_id === lead.id)
  if (rows.length) return rows.map(r => ({ uid: r.user_id, share: r.share / 100 }))
  return [{ uid: lead.assigned_rep, share: 1 }]
}

/** Is this rep on the lead (main rep or part of a split)? */
export const onLead = (lead: Lead, splits: LeadSplit[], uid: string | null) =>
  repShares(lead, splits).some(r => r.uid === uid)

/** This rep's share of the lead (0 when they're not on it). */
export const shareOf = (lead: Lead, splits: LeadSplit[], uid: string | null) =>
  repShares(lead, splits).find(r => r.uid === uid)?.share ?? 0

/** "Jose" or "Jose + Barion" */
export function repNames(lead: Lead, splits: LeadSplit[], name: (id: string | null) => string) {
  return repShares(lead, splits).map(r => name(r.uid)).join(' + ')
}
