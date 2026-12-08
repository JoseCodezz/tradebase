import { todayISO } from './store'

export type Period = 'week' | 'month' | 'year' | 'all'
export const PERIODS: { id: Period; label: string; phrase: string }[] = [
  { id: 'week', label: 'Week', phrase: 'this week' },
  { id: 'month', label: 'Month', phrase: 'this month' },
  { id: 'year', label: 'Year', phrase: 'this year' },
  { id: 'all', label: 'All time', phrase: 'so far' },
]

/** First day (YYYY-MM-DD) of the period. Weeks start Monday. */
export function since(p: Period) {
  const t = todayISO()
  if (p === 'all') return '0000-01-01'
  if (p === 'month') return t.slice(0, 7) + '-01'
  if (p === 'year') return t.slice(0, 4) + '-01-01'
  const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
