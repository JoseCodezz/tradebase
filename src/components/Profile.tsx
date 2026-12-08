import { useState } from 'react'
import { Camera, LogOut } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import Avatar from './Avatar'
import AvatarCropper from './AvatarCropper'

const ROLE: Record<string, string> = { owner: 'Owner', office: 'Office', rep: 'Sales rep', crew: 'Crew' }

/** Your profile: photo, name, sign out. */
export default function Profile({ onClose }: { onClose: () => void }) {
  const { me, org, members, refresh } = useStore()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [file, setFile] = useState<File | null>(null)
  if (!me) return null
  const hasPhoto = !!members.find(m => m.user_id === me.user_id)?.avatar_path

  // picking a photo opens the cropper; saving uploads the cropped square
  const pick = (f: File | undefined) => { if (f) { setErr(''); setFile(f) } }
  async function save(photo: Blob) {
    setBusy(true); setErr('')
    try { await api.setAvatar(me!.user_id, photo); await refresh(); setFile(null) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal profile" onClick={e => e.stopPropagation()}>
        {file ? (
          <>
            <h2 style={{ textAlign: 'center' }}>Position your photo</h2>
            <AvatarCropper file={file} busy={busy} onCancel={() => setFile(null)} onSave={save} />
            {err && <div className="error">{err}</div>}
          </>
        ) : <>
        <label className="profile-photo" aria-label="Change profile photo">
          <Avatar uid={me.user_id} size={112} />
          <span className="profile-cam"><Camera size={18} /></span>
          <input type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <div style={{ textAlign: 'center' }}>
          <h2>{me.display_name}</h2>
          <div className="muted">{ROLE[me.role] ?? me.role} · {org?.name}</div>
        </div>
        <label className="btn primary big" style={{ justifyContent: 'center', cursor: 'pointer' }}>
          <Camera size={18} />{hasPhoto ? 'Change photo' : 'Add a profile photo'}
          <input type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {err && <div className="error">{err}</div>}
        <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>Your photo shows on the leaderboard and the Team page.</p>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn ghost" onClick={() => api.signOut()}><LogOut size={16} />Sign out</button>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
        </>}
      </div>
    </div>
  )
}
