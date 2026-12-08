import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Trophy } from 'lucide-react'
import { useStore, money, todayISO } from '../lib/store'
import { WON_STAGES, type Lead, type LeadSplit, type Member } from '../lib/types'
import { onLead, shareOf } from '../lib/credit'
import Avatar from './Avatar'

type Period = 'week' | 'month' | 'year'
type Metric = 'revenue' | 'jobs'
const PERIODS: [Period, string][] = [['week', 'This week'], ['month', 'This month'], ['year', 'This year']]

function since(p: Period) {
  const t = todayISO()
  if (p === 'month') return t.slice(0, 7) + '-01'
  if (p === 'year') return t.slice(0, 4) + '-01-01'
  const d = new Date(); const back = (d.getDay() + 6) % 7   // week starts Monday
  d.setDate(d.getDate() - back)
  return d.toISOString().slice(0, 10)
}

export interface Standing { m: Member; revenue: number; jobs: number; rank: number; value: number }

// Ranks reps by revenue sold (their share of split jobs) or by jobs sold, for jobs sold in the period.
export function standings(leads: Lead[], splits: LeadSplit[], members: Member[], p: Period, metric: Metric): Standing[] {
  const from = since(p)
  const sold = leads.filter(l => WON_STAGES.includes(l.stage) && l.sold_at && l.sold_at.slice(0, 10) >= from)
  const reps = members.filter(m => m.active && (m.role === 'rep' || m.role === 'owner'))
  const rows = reps.map(m => {
    const mine = sold.filter(l => onLead(l, splits, m.user_id))
    const revenue = mine.reduce((s, l) => s + (l.sold_value ?? l.estimated_value ?? 0) * shareOf(l, splits, m.user_id), 0)
    return { m, revenue, jobs: mine.length, rank: 0, value: metric === 'revenue' ? revenue : mine.length }
  }).sort((a, b) => b.value - a.value || a.m.display_name.localeCompare(b.m.display_name))
  rows.forEach((r, i) => { r.rank = i > 0 && r.value === rows[i - 1].value ? rows[i - 1].rank : i + 1 })
  return rows
}

const show = (v: number, metric: Metric) => metric === 'revenue' ? money(v) : `${v} ${v === 1 ? 'job' : 'jobs'}`

/** Where you stand compared to the person just above you. */
function chase(rows: Standing[], uid: string | undefined, metric: Metric, period: Period) {
  const i = rows.findIndex(r => r.m.user_id === uid)
  if (i < 0) return null
  const me = rows[i]
  const when = PERIODS.find(x => x[0] === period)![1].toLowerCase()
  if (me.value === 0) return `Close a job ${when} to get on the board.`
  const tied = rows.filter(r => r.rank === me.rank && r !== me).map(r => r.m.display_name.split(' ')[0])
  const tie = tied.length ? `tied with ${tied.join(' and ')}` : ''
  if (me.rank === 1) {
    if (tie) return `You're ${tie} for first ${when}.`
    const next = rows.find(r => r.rank > 1)
    return next && next.value > 0 ? `You're in first, ahead by ${show(me.value - next.value, metric)}.` : `You're in first ${when}.`
  }
  const above = [...rows].reverse().find(r => r.rank < me.rank)!
  const gap = above.value - me.value
  return `You're #${me.rank}${tie ? ` (${tie})` : ''}, ${show(gap, metric)} behind ${above.m.display_name.split(' ')[0]}.`
}

export default function Leaderboard() {
  const { leads, splits, members, me } = useStore()
  const [period, setPeriod] = useState<Period>('month')
  const [metric, setMetric] = useState<Metric>('revenue')
  const rows = standings(leads, splits, members, period, metric)
  const top = rows.slice(0, 3)
  const rest = rows.slice(3)
  const max = Math.max(1, ...rows.map(r => r.value))
  const line = chase(rows, me?.user_id, metric, period)
  const podium = [top[1], top[0], top[2]].filter(Boolean) as Standing[]

  return (
    <section className="board-card">
      <div className="board-head">
        <h2><Trophy size={20} />Leaderboard</h2>
        <div className="board-toggles">
          <div className="seg-mini">{PERIODS.map(([k, l]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}</div>
          <div className="seg-mini two"><button className={metric === 'revenue' ? 'on' : ''} onClick={() => setMetric('revenue')}>Revenue</button><button className={metric === 'jobs' ? 'on' : ''} onClick={() => setMetric('jobs')}>Jobs sold</button></div>
        </div>
      </div>
      {line && <p className="board-line">{line}</p>}

      {rows.length === 0 ? <div className="empty small">Add reps on the Team page to start the leaderboard.</div> : (
        <>
          <div className="podium">
            {podium.map(r => (
              <div key={r.m.user_id} className={'pod p' + r.rank + (r.m.user_id === me?.user_id ? ' me' : '')}>
                <div className="pod-av"><Avatar uid={r.m.user_id} size={r.rank === 1 ? 84 : 64} ring /><span className="pod-rank">{r.rank}</span></div>
                <b className="pod-name">{r.m.display_name.split(' ')[0]}</b>
                <span className="pod-val">{show(r.value, metric)}</span>
                <span className="pod-sub">{metric === 'revenue' ? `${r.jobs} ${r.jobs === 1 ? 'job' : 'jobs'}` : money(r.revenue)}</span>
                <div className="pod-step" />
              </div>
            ))}
          </div>
          {rest.length > 0 && (
            <div className="board-list">
              {rest.map(r => (
                <div key={r.m.user_id} className={'board-row' + (r.m.user_id === me?.user_id ? ' me' : '')}>
                  <span className="board-rank">{r.rank}</span>
                  <Avatar uid={r.m.user_id} size={34} />
                  <span className="grow">{r.m.display_name}</span>
                  <span className="board-bar"><i style={{ width: `${(r.value / max) * 100}%` }} /></span>
                  <b>{show(r.value, metric)}</b>
                </div>
              ))}
            </div>
          )}
          <p className="small muted" style={{ margin: '10px 0 0' }}>Counts jobs sold in the period. Jobs sold together count for each rep, with revenue split by share.</p>
        </>
      )}
    </section>
  )
}

/** Small card for Today: your rank this month and who's just ahead. */
export function MyRank() {
  const { leads, splits, members, me } = useStore()
  if (!me || (me.role !== 'rep' && me.role !== 'owner')) return null
  const rows = standings(leads, splits, members, 'month', 'revenue')
  const mine = rows.find(r => r.m.user_id === me.user_id)
  if (!mine || rows.length < 2) return null
  return (
    <Link to="/team" className="my-rank">
      <Avatar uid={me.user_id} size={44} />
      <div className="grow">
        <div className="my-rank-top"><b>#{mine.rank}</b> this month · {money(mine.revenue)}</div>
        <div className="small muted">{chase(rows, me.user_id, 'revenue', 'month')}</div>
      </div>
      <span className="small accent" style={{ display: 'flex', alignItems: 'center' }}>Leaderboard<ChevronRight size={16} /></span>
    </Link>
  )
}
