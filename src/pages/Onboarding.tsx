import { useState, type FormEvent } from 'react'
import { Copy, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import BrandLogo from '../components/BrandLogo'

/**
 * Signed in but not part of any company yet. Almost always this means the
 * invite went to a different email, so that comes first; starting a brand-new
 * company is the secondary option.
 */
export default function Onboarding() {
  const { user, reloadSession } = useStore()
  const [creating, setCreating] = useState(false)
  const [company, setCompany] = useState('')
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [copied, setCopied] = useState(false)

  async function create(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try { await api.createOrganization(company, name); await reloadSession() }
    catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  async function checkAgain() {
    setChecking(true)
    try { await api.acceptInvites(); await reloadSession() } catch { /* nothing to join yet */ }
    setChecking(false)
  }
  async function copy() {
    try { await navigator.clipboard.writeText(user?.email ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
  }

  return (
    <div className="login-form onboard" style={{ minHeight: '100%' }}>
      {!creating ? (
        <div className="stack" style={{ gap: 16, width: 'min(420px, 100%)' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}><BrandLogo height={84} /></div>
          <h1 style={{ fontSize: 30 }}>You're not on a team yet</h1>
          <p className="muted" style={{ margin: 0 }}>
            Your company has to invite this exact email. If they invited a different one, ask them to invite this one, or sign out and use the invited email.
          </p>
          <div className="onboard-email">
            <span className="grow">{user?.email}</span>
            <button className="btn sm" onClick={copy}><Copy size={14} />{copied ? 'Copied' : 'Copy'}</button>
          </div>
          <button className="btn primary big" style={{ justifyContent: 'center' }} onClick={checkAgain} disabled={checking}>
            <RefreshCw size={17} />{checking ? 'Checking…' : "I've been invited, check again"}
          </button>
          <button className="btn" style={{ justifyContent: 'center' }} onClick={() => api.signOut()}>Sign out and use another email</button>
          <button className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={() => setCreating(true)}>Starting a brand-new company instead?</button>
        </div>
      ) : (
        <form onSubmit={create}>
          <h1 style={{ fontSize: 30 }}>Start a new company</h1>
          <p className="muted" style={{ margin: 0 }}>Only do this if you're the owner setting up a company for the first time. If you work for a company already on here, go back and ask them to invite {user?.email}.</p>
          <label className="field">Company name<input className="input" required value={company} onChange={e => setCompany(e.target.value)} /></label>
          <label className="field">Your name<input className="input" required value={name} onChange={e => setName(e.target.value)} /></label>
          {err && <div className="error">{err}</div>}
          <button className="btn primary big" disabled={busy} style={{ justifyContent: 'center' }}>Create company</button>
          <button type="button" className="btn ghost" onClick={() => setCreating(false)}>Back</button>
        </form>
      )}
    </div>
  )
}
