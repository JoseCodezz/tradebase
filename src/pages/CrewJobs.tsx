import { useEffect, useState } from 'react'
import { AlertTriangle, Camera, ChevronDown, MapPin, Navigation, StickyNote, User } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Lead, Photo } from '../lib/types'

/** What a crew member sees: the jobs they're on, where to go, and a place to add photos. */
export default function CrewJobs() {
  const { leads, me } = useStore()
  const first = me?.display_name.split(' ')[0]

  return (
    <div className="page crew">
      <div className="page-head"><div><h1>{first ? `Hi ${first}.` : 'My jobs'}</h1><p>{leads.length === 0 ? 'No jobs assigned to you yet.' : `You're on ${leads.length} ${leads.length === 1 ? 'job' : 'jobs'}. Take photos as you work.`}</p></div></div>
      <div className="crew-list">
        {leads.map(l => <CrewJob key={l.id} lead={l} />)}
      </div>
    </div>
  )
}

const PHASES: [string, string][] = [['before', 'Before'], ['during', 'During'], ['after', 'After'], ['damage', 'Damage']]

function CrewJob({ lead }: { lead: Lead }) {
  const { org } = useStore()
  const [photos, setPhotos] = useState<Photo[]>([])
  const [phase, setPhase] = useState('before')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [scope, setScope] = useState(false)
  const place = [lead.address, lead.city].filter(Boolean).join(', ')
  const load = () => api.photos(lead.id).then(setPhotos)
  useEffect(() => { load() }, [lead.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(true); setErr('')
    try { for (const f of Array.from(files)) await api.uploadPhoto(org!.id, lead.id, f, phase, '') }
    catch (e) { setErr((e as Error).message) }
    setBusy(false); load()
  }

  return (
    <article className="crew-job">
      <div className="crew-top">
        <div className="small" style={{ opacity: .8 }}>{lead.job_type}</div>
        <h2>{lead.address || 'Address not added yet'}</h2>
        {lead.city && <div className="crew-city">{lead.city}</div>}
        {lead.customer_name && <div className="crew-owner"><User size={15} />Homeowner: <b>{lead.customer_name}</b></div>}
        {place && (
          <a className="pbtn white" href={`https://maps.google.com/?q=${encodeURIComponent(place)}`} target="_blank" rel="noreferrer">
            <Navigation size={17} />Directions
          </a>
        )}
      </div>

      {lead.scope_warnings && (
        <div className="crew-warn"><AlertTriangle size={20} style={{ flexShrink: 0 }} /><div><b>Do not:</b> {lead.scope_warnings}</div></div>
      )}
      {lead.crew_notes && (
        <div className="crew-notes"><StickyNote size={18} style={{ flexShrink: 0, marginTop: 1 }} /><div><b>Notes</b><br />{lead.crew_notes}</div></div>
      )}
      {lead.scope_of_work && (
        <div className="crew-scope">
          <button onClick={() => setScope(!scope)} aria-expanded={scope}><MapPin size={16} />What we're doing on this job<ChevronDown size={16} style={{ marginLeft: 'auto', transform: scope ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} /></button>
          {scope && <p>{lead.scope_of_work}</p>}
        </div>
      )}

      <div className="crew-photos">
        <div className="seg-mini" role="radiogroup" aria-label="Photo type">
          {PHASES.map(([k, label]) => <button key={k} role="radio" aria-checked={phase === k} className={phase === k ? 'on' : ''} onClick={() => setPhase(k)}>{label}</button>)}
        </div>
        <label className="pbtn black crew-add">
          <Camera size={19} />{busy ? 'Uploading…' : `Add ${phase} photos`}
          <input type="file" accept="image/*" multiple capture="environment" hidden onChange={e => upload(e.target.files)} />
        </label>
        {err && <div className="error">{err}</div>}
        {photos.length > 0 && (
          <div className="crew-grid">
            {photos.map(p => (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer">
                {p.url ? <img src={p.url} alt={p.phase} /> : <span />}
                <em>{p.phase}</em>
              </a>
            ))}
          </div>
        )}
        <div className="small muted">{photos.length ? `${photos.length} photo${photos.length === 1 ? '' : 's'} on this job` : 'No photos yet.'}</div>
      </div>
    </article>
  )
}
