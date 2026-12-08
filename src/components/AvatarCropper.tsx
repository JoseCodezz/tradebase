import { useEffect, useRef, useState } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import { cropSquare } from '../lib/image'

const V = 280            // size of the crop window on screen
const MAX_ZOOM = 4

/** Drag the photo and zoom so your face sits in the circle, then save. */
export default function AvatarCropper({ file, busy, onCancel, onSave }: {
  file: File; busy: boolean; onCancel: () => void; onSave: (photo: Blob) => void
}) {
  const [src] = useState(() => URL.createObjectURL(file))
  const img = useRef<HTMLImageElement>(null)
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [off, setOff] = useState({ x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; zoom: number } | null>(null)

  useEffect(() => () => URL.revokeObjectURL(src), [src])

  const scale = nat ? (V / Math.min(nat.w, nat.h)) * zoom : 1
  // keep the photo covering the whole circle
  const clamp = (o: { x: number; y: number }, z = zoom) => {
    if (!nat) return o
    const s = (V / Math.min(nat.w, nat.h)) * z
    const mx = Math.max(0, (nat.w * s - V) / 2), my = Math.max(0, (nat.h * s - V) / 2)
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) }
  }
  const setZoomTo = (z: number) => { const nz = Math.min(MAX_ZOOM, Math.max(1, z)); setZoom(nz); setOff(o => clamp(o, nz)) }

  function down(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom }
    }
  }
  function move(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      setZoomTo(pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d)
    } else if (pointers.current.size === 1) {
      setOff(o => clamp({ x: o.x + e.clientX - prev.x, y: o.y + e.clientY - prev.y }))
    }
  }
  function up(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  async function save() {
    if (!nat || !img.current) return
    const left = (V - nat.w * scale) / 2 + off.x
    const top = (V - nat.h * scale) / 2 + off.y
    onSave(await cropSquare(img.current, -left / scale, -top / scale, V / scale))
  }

  return (
    <div className="cropper">
      <div className="crop-box" style={{ width: V, height: V }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={e => setZoomTo(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}>
        <img ref={img} src={src} alt="" draggable={false}
          onLoad={e => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={nat ? { width: nat.w * scale, height: nat.h * scale, transform: `translate(calc(-50% + ${off.x}px), calc(-50% + ${off.y}px))` } : { opacity: 0 }} />
        <div className="crop-mask" />
      </div>
      <div className="crop-zoom">
        <button className="btn ghost sm" aria-label="Zoom out" onClick={() => setZoomTo(zoom / 1.2)}><ZoomOut size={18} /></button>
        <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={e => setZoomTo(Number(e.target.value))} aria-label="Zoom" />
        <button className="btn ghost sm" aria-label="Zoom in" onClick={() => setZoomTo(zoom * 1.2)}><ZoomIn size={18} /></button>
      </div>
      <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>Drag to move your face into the circle. Zoom with the slider{'ontouchstart' in window ? ' or pinch' : ''}.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={busy || !nat}>{busy ? 'Saving…' : 'Save photo'}</button>
      </div>
    </div>
  )
}
