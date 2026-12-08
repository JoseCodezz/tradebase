import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { initials } from '../lib/initials'

/** A person's profile photo, or their initials until they add one. */
export default function Avatar({ uid, size = 32, ring = false }: { uid: string | null | undefined; size?: number; ring?: boolean }) {
  const { members, me } = useStore()
  const m = members.find(x => x.user_id === uid) ?? (me?.user_id === uid ? me : undefined)
  const url = api.avatarUrl(m?.avatar_path)
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) }
  return url
    ? <img className={'avatar img' + (ring ? ' ring' : '')} src={url} alt={m?.display_name ?? ''} style={style} />
    : <span className={'avatar' + (ring ? ' ring' : '')} style={style} title={m?.display_name}>{initials(m?.display_name ?? '?')}</span>
}
