import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, Crown } from 'lucide-react'
import { useStore, money } from '../lib/store'
import { WON_STAGES, type Lead, type LeadSplit, type Member } from '../lib/types'
import { onLead, shareOf } from '../lib/credit'
import { PERIODS, since, type Period } from '../lib/period'
import { ALWAYS_SHOWN, WORK } from '../lib/work'
import Avatar from './Avatar'

type Metric = 'revenue' | 'jobs'

export interface Standing { m: Member; revenue: number; jobs: number; rank: number; value: number }

// Ranks reps by revenue sold (their share of split jobs) or by jobs sold, for jobs sold in the period.
export function standings(leads: Lead[], splits: LeadSplit[], members: Member[], p: Period, metric: Metric, work = 'all'): Standing[] {
  const from = since(p)
  const types = WORK.find(w => w.id === work)?.types
  const sold = leads.filter(l => WON_STAGES.includes(l.stage) && l.sold_at && l.sold_at.slice(0, 10) >= from && (!types || types.includes(l.job_type)))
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
const first = (m: Member) => m.display_name.split(' ')[0]

/** One line on where you stand and what it takes to move up. */
function chase(rows: Standing[], uid: string | undefined, metric: Metric, phrase: string, what = '') {
  const i = rows.findIndex(r => r.m.user_id === uid)
  if (i < 0) return null
  const me = rows[i]
  if (me.value === 0) return `Close a${what ? ' ' + what : ''} job ${phrase} to get on the board.`
  const tied = rows.filter(r => r.rank === me.rank && r !== me).map(r => first(r.m))
  const tie = tied.length ? `tied with ${tied.join(' and ')}` : ''
  if (me.rank === 1) {
    if (tie) return `You're ${tie} for first.`
    const next = rows.find(r => r.rank > 1 && r.value > 0)
    return next ? `You're in first, ${show(me.value - next.value, metric)} ahead of ${first(next.m)}.` : `You're in first ${phrase}.`
  }
  const above = [...rows].reverse().find(r => r.rank < me.rank)!
  return `${show(above.value - me.value, metric)} to pass ${first(above.m)}${tie ? ` (you're ${tie})` : ''}.`
}

const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

export default function Leaderboard({ period }: { period: Period }) {
  const { leads, splits, members, me } = useStore()
  const [metric, setMetric] = useState<Metric>('revenue')
  const [work, setWork] = useState('all')
  const kinds = WORK.filter(w => ALWAYS_SHOWN.includes(w.id) || leads.some(l => w.types.includes(l.job_type) && WON_STAGES.includes(l.stage)))
  const workLabel = WORK.find(w => w.id === work)?.label
  const phrase = PERIODS.find(p => p.id === period)!.phrase

  const rows = standings(leads, splits, members, period, metric, work)
  const ranked = rows.filter(r => r.value > 0)          // only people with sales are ranked
  const waiting = rows.filter(r => r.value === 0)
  const mine = rows.find(r => r.m.user_id === me?.user_id)
  const line = chase(rows, me?.user_id, metric, phrase, workLabel?.toLowerCase())
  const max = Math.max(1, ...ranked.map(r => r.value))
  // podium spots: first in the middle, second left, third right
  const podium = ranked.slice(0, 3).map((r, i) => ({ r, spot: ['first', 'second', 'third'][i] }))
  const list = ranked.slice(3)

  return (
    <section className="lb">
      <div className="lb-top">
        <div className="lb-filters">
          <label className="lb-select">
            <select value={work} onChange={e => setWork(e.target.value)} aria-label="Kind of work">
              <option value="all">All work</option>
              {kinds.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
            <ChevronDown size={15} />
          </label>
          <div className="lb-seg" role="radiogroup" aria-label="Rank by">
            <button role="radio" aria-checked={metric === 'revenue'} className={metric === 'revenue' ? 'on' : ''} onClick={() => setMetric('revenue')}>Revenue</button>
            <button role="radio" aria-checked={metric === 'jobs'} className={metric === 'jobs' ? 'on' : ''} onClick={() => setMetric('jobs')}>Jobs</button>
          </div>
        </div>
      </div>

      {rows.length === 0 ? <div className="lb-empty">Add reps on the People tab to start the leaderboard.</div> : ranked.length === 0 ? (
        <div className="lb-empty">No {workLabel ? workLabel.toLowerCase() + ' ' : ''}jobs sold {phrase} yet.<br />The first one takes the top spot.</div>
      ) : (
        <>
          <div className={'lb-podium n' + podium.length}>
            {podium.map(({ r, spot }) => (
              <div key={r.m.user_id} className={'lb-pod ' + spot + (r.m.user_id === me?.user_id ? ' me' : '')}>
                {spot === 'first' && <Crown className="lb-crown" size={26} />}
                <div className="lb-av"><Avatar uid={r.m.user_id} size={spot === 'first' ? 96 : 72} /><span className="lb-badge">{r.rank}</span></div>
                <div className="lb-name">{first(r.m)}{r.m.user_id === me?.user_id && <span> (you)</span>}</div>
                <div className="lb-val">{show(r.value, metric)}</div>
                <div className="lb-sub">{metric === 'revenue' ? `${r.jobs} ${r.jobs === 1 ? 'job' : 'jobs'}` : money(r.revenue)}</div>
              </div>
            ))}
          </div>

          {list.length > 0 && (
            <ol className="lb-list" start={4}>
              {list.map(r => (
                <li key={r.m.user_id} className={r.m.user_id === me?.user_id ? 'me' : ''} style={{ ['--w' as string]: `${(r.value / max) * 100}%` }}>
                  <span className="lb-rank">{r.rank}</span>
                  <Avatar uid={r.m.user_id} size={38} />
                  <span className="lb-who"><b>{r.m.display_name}</b><small>{metric === 'revenue' ? `${r.jobs} ${r.jobs === 1 ? 'job' : 'jobs'}` : money(r.revenue)}</small></span>
                  <span className="lb-amt">{show(r.value, metric)}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      {mine && line && (
        <div className="lb-you">
          <Avatar uid={mine.m.user_id} size={40} />
          <div className="grow">
            <div className="lb-you-top">{mine.value > 0 ? <><b>{ordinal(mine.rank)}</b> · {show(mine.value, metric)}</> : <b>Not ranked yet</b>}</div>
            <div className="lb-you-line">{line}</div>
          </div>
        </div>
      )}

      {waiting.length > 0 && ranked.length > 0 && (
        <div className="lb-waiting">
          <span>No sales yet</span>
          <div className="lb-faces">{waiting.map(r => <Avatar key={r.m.user_id} uid={r.m.user_id} size={28} />)}</div>
          <span className="lb-names">{waiting.map(r => first(r.m)).join(', ')}</span>
        </div>
      )}
    </section>
  )
}

/** Small card for Today: your rank this month and the gap to the next rep. */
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
        <div className="my-rank-top">{mine.value > 0 ? <><b>{ordinal(mine.rank)}</b> this month · {money(mine.revenue)}</> : <b>Not on the board yet</b>}</div>
        <div className="small muted">{chase(rows, me.user_id, 'revenue', 'this month')}</div>
      </div>
      <span className="small accent" style={{ display: 'flex', alignItems: 'center' }}>Leaderboard<ChevronRight size={16} /></span>
    </Link>
  )
}
