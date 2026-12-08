import { useState } from 'react'
import { Camera, Clock, Plus, Receipt, Trash2, Users } from 'lucide-react'
import { api } from '../lib/api'
import { useStore, money, todayISO } from '../lib/store'
import type { CostCategory, Lead, PayMethod } from '../lib/types'
import { jobMoney } from '../lib/jobFlow'

const CATS: [CostCategory, string][] = [['materials', 'Materials'], ['dumpster', 'Dumpster'], ['labor', 'Labor'], ['permit', 'Permit fee'], ['other', 'Other']]
const catLabel = (c: CostCategory) => CATS.find(x => x[0] === c)?.[1] ?? c
const short = (d: string) => new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Money for one job: price vs. what it costs us (receipts, planned costs, crew pay) → net
export default function JobMoney({ lead }: { lead: Lead }) {
  const { costs, payments, assignments, memberName, can, refresh } = useStore()
  const m = jobMoney(lead, costs, payments, assignments)
  const pct = (x: number) => m.price ? `${Math.max(0, Math.min(100, (x / m.price) * 100)).toFixed(1)}%` : '0%'
  const [adding, setAdding] = useState(false)
  const admin = can('owner', 'office')

  async function openReceipt(path: string) {
    const url = await api.receiptUrl(path)
    if (url) window.open(url, '_blank')
  }

  return (
    <>
      <div className="jcols">
        <div className="panel">
          <div className="section-title"><h2>Money</h2><span className="small muted">gross vs. net</span></div>
          {m.price === 0 ? (
            <div className="empty small">Add the job price under Customer (estimate or sold for) to see net.</div>
          ) : (
            <div className="mbox">
              <div className="mrow"><span>Job price</span><b>{money(m.price)}</b></div>
              <div className="mrow"><span>Spent so far</span><span>−{money(m.spent)}</span></div>
              <div className="mrow muted"><span>Still to pay (planned)</span><span>−{money(m.planned)}</span></div>
              <div className="mbar"><i className="s" style={{ width: pct(m.spent) }} /><i className="p" style={{ width: pct(m.planned) }} /><i className="n" style={{ width: pct(Math.max(0, m.net)) }} /></div>
              <div className="mlegend"><span><i className="s" />Spent</span><span><i className="p" />Planned</span><span><i className="n" />Net</span></div>
              <div className={'mrow mnet' + (m.net < 0 ? ' neg' : '')}><span>Net (planned)</span><span>{money(m.net)} · {Math.round((m.net / m.price) * 100)}%</span></div>
              <div className="mrow small muted"><span>Collected from customer</span><span>{money(m.collected)} of {money(m.price)}</span></div>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="section-title">
            <h2>Costs and receipts</h2>
            {!adding && <button className="btn soft sm" onClick={() => setAdding(true)}><Plus size={14} />Add receipt</button>}
          </div>
          {adding && <CostForm lead={lead} onDone={() => setAdding(false)} />}
          {m.costs.length === 0 && m.crew.length === 0 && !adding && (
            <div className="empty small">No costs yet. Add receipts as you pay for materials, the dumpster and the permit.</div>
          )}
          {m.costs.map(c => (
            <div key={c.id} className={'crow' + (c.planned ? ' planned' : '')}>
              <span className="cico">{c.planned ? <Clock size={16} /> : <Receipt size={16} />}</span>
              <div className="grow">
                {c.vendor}
                <div className="small muted">
                  {catLabel(c.category)} · {c.planned ? 'planned' : c.spent_on ? short(c.spent_on) : 'paid'}
                  {c.receipt_path && <> · <button className="linkish" onClick={() => openReceipt(c.receipt_path!)}>View receipt</button></>}
                </div>
              </div>
              {c.planned && <button className="btn sm" onClick={async () => { await api.updateCost(c.id, { planned: false, spent_on: todayISO() }); refresh() }}>Mark paid</button>}
              <b className="camt">{money(c.amount)}</b>
              {admin && <button className="btn ghost sm" aria-label="Delete cost" onClick={async () => { await api.deleteCost(c.id); refresh() }}><Trash2 size={14} /></button>}
            </div>
          ))}
          {m.crew.map(a => (
            <div key={a.user_id} className={'crow' + (a.paid_out ? '' : ' planned')}>
              <span className="cico"><Users size={16} /></span>
              <div className="grow">{memberName(a.user_id)}<div className="small muted">Labor · {a.paid_out ? 'paid out' : 'planned'} · from the Crew tab</div></div>
              <b className="camt">{money(a.pay_amount)}</b>
            </div>
          ))}
        </div>
      </div>
      <CustomerPayments lead={lead} />
    </>
  )
}

function CostForm({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const { org, refresh } = useStore()
  const [vendor, setVendor] = useState('')
  const [cat, setCat] = useState<CostCategory>('materials')
  const [amount, setAmount] = useState('')
  const [planned, setPlanned] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const n = Number(amount.replace(/[^0-9.]/g, ''))
    if (!vendor.trim() || !n) { setErr('Add who was paid and the amount.'); return }
    setBusy(true); setErr('')
    try {
      await api.addCost({ org_id: org!.id, lead_id: lead.id, vendor: vendor.trim(), category: cat, amount: n, planned, spent_on: planned ? null : todayISO(), note: null }, planned ? null : photo)
      await refresh(); onDone()
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <form className="cform" onSubmit={save}>
      <input className="input" placeholder="Who was paid (ABC Supply…)" value={vendor} onChange={e => setVendor(e.target.value)} autoFocus />
      <div className="row">
        <select className="input" value={cat} onChange={e => setCat(e.target.value as CostCategory)}>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input className="input" inputMode="decimal" placeholder="$ amount" value={amount} onChange={e => setAmount(e.target.value)} />
      </div>
      <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
        <input type="checkbox" checked={planned} onChange={e => setPlanned(e.target.checked)} />Not paid yet (planned cost)
      </label>
      {!planned && (
        <label className="btn sm" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>
          <Camera size={15} />{photo ? photo.name.slice(0, 24) : 'Photo of receipt'}
          <input type="file" accept="image/*,application/pdf" capture="environment" hidden onChange={e => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
      )}
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn sm" onClick={onDone}>Cancel</button>
        <button className="btn sm primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

const METHODS: PayMethod[] = ['check', 'cash', 'card', 'financing', 'insurance', 'other']

function CustomerPayments({ lead }: { lead: Lead }) {
  const { org, payments, refresh, memberName } = useStore()
  const list = payments.filter(p => p.lead_id === lead.id)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PayMethod>('check')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')

  async function add() {
    const n = Number(amount.replace(/[^0-9.]/g, ''))
    if (!n) return
    await api.addPayment({ org_id: org!.id, lead_id: lead.id, amount: n, method, received_on: date, note })
    setAmount(''); setNote(''); await refresh()
  }

  return (
    <div className="panel">
      <div className="section-title"><h2>Payments from the customer</h2><span className="small muted">{list.length} recorded</span></div>
      {list.map(p => (
        <div key={p.id} className="crow">
          <span className="cico in">$</span>
          <div className="grow">{p.note || 'Payment'}<div className="small muted" style={{ textTransform: 'capitalize' }}>{p.method} · {short(p.received_on)} · {memberName(p.recorded_by)}</div></div>
          <b className="camt" style={{ color: 'var(--ok)' }}>{money(p.amount)}</b>
        </div>
      ))}
      <div className="pform">
        <input className="input" inputMode="decimal" placeholder="Amount ($)" value={amount} onChange={e => setAmount(e.target.value)} />
        <select className="input" value={method} onChange={e => setMethod(e.target.value as PayMethod)}>{METHODS.map(m => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}</select>
        <input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} />
        <input className="input" placeholder="Note (deposit, final, check #…)" value={note} onChange={e => setNote(e.target.value)} />
        <button className="btn primary" onClick={add}>Record payment</button>
      </div>
    </div>
  )
}
