import { useState } from 'react'
import { Plus, Users, X } from 'lucide-react'
import { api } from '../lib/api'
import { useStore, money } from '../lib/store'
import type { Lead } from '../lib/types'

type Row = { user_id: string; share: string }

/** Two or more reps sold this job together: who's on it and how the credit splits. */
export default function RepSplit({ lead }: { lead: Lead }) {
  const { org, members, splits, memberName, refresh } = useStore()
  const saved = splits.filter(s => s.lead_id === lead.id)
  const reps = members.filter(m => m.role !== 'crew' && m.active)
  const [rows, setRows] = useState<Row[] | null>(null)   // null = not editing
  const [err, setErr] = useState('')
  const price = lead.sold_value ?? lead.estimated_value ?? 0

  function start() {
    setErr('')
    if (saved.length) setRows(saved.map(s => ({ user_id: s.user_id, share: String(s.share) })))
    else setRows([{ user_id: lead.assigned_rep ?? '', share: '50' }, { user_id: '', share: '50' }])
  }
  const total = (rows ?? []).reduce((s, r) => s + (Number(r.share) || 0), 0)

  async function save() {
    if (!rows) return
    const clean = rows.map(r => ({ user_id: r.user_id, share: Number(r.share) }))
    if (clean.some(r => !r.user_id)) return setErr('Pick a rep for every line.')
    if (new Set(clean.map(r => r.user_id)).size !== clean.length) return setErr('Each rep can only be listed once.')
    if (clean.some(r => !(r.share > 0))) return setErr('Every rep needs a share above 0%.')
    if (Math.abs(total - 100) > 0.01) return setErr(`Shares add up to ${total}%. They need to add up to 100%.`)
    await api.setSplits(org!.id, lead.id, clean.length > 1 ? clean : [])
    setRows(null); await refresh()
  }
  async function clear() { await api.setSplits(org!.id, lead.id, []); setRows(null); await refresh() }

  if (!rows) {
    return (
      <div className="split">
        {saved.length ? (
          <>
            <div className="split-head"><Users size={16} /><b>Sold together</b><button className="btn sm" onClick={start}>Edit split</button></div>
            {saved.map(s => (
              <div key={s.user_id} className="split-row read">
                <span className="grow">{memberName(s.user_id)}</span>
                <span className="muted">{s.share}%</span>
                {price > 0 && <b>{money(price * s.share / 100)}</b>}
              </div>
            ))}
          </>
        ) : (
          <button className="btn soft sm" onClick={start}><Users size={15} />Sold with another rep? Split the credit</button>
        )}
      </div>
    )
  }

  return (
    <div className="split">
      <div className="split-head"><Users size={16} /><b>Split the credit</b><span className="small muted">Shares add up to 100%</span></div>
      {rows.map((r, i) => (
        <div key={i} className="split-row">
          <select className="input" value={r.user_id} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, user_id: e.target.value } : x))}>
            <option value="">Choose a rep…</option>
            {reps.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
          </select>
          <div className="split-pct"><input className="input" inputMode="decimal" value={r.share} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, share: e.target.value.replace(/[^0-9.]/g, '') } : x))} /><span>%</span></div>
          {price > 0 && <span className="split-amt">{money(price * (Number(r.share) || 0) / 100)}</span>}
          {rows.length > 2 && <button className="btn ghost sm" aria-label="Remove rep" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X size={14} /></button>}
        </div>
      ))}
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn sm" onClick={() => { const n = rows.length + 1; setRows([...rows.map(x => ({ ...x, share: String(Math.round(1000 / n) / 10) })), { user_id: '', share: String(Math.round(1000 / n) / 10) }]) }}><Plus size={14} />Add a rep</button>
        <span className={'small ' + (Math.abs(total - 100) > 0.01 ? 'error' : 'muted')}>Total {total}%</span>
        <span className="grow" />
        {saved.length > 0 && <button className="btn ghost sm" onClick={clear}>Remove split</button>}
        <button className="btn sm" onClick={() => setRows(null)}>Cancel</button>
        <button className="btn sm primary" onClick={save}>Save split</button>
      </div>
      {err && <div className="error">{err}</div>}
    </div>
  )
}
