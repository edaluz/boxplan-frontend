import { useEffect, useRef, useState } from 'react'

const OUT = 256 // px de la imagen final (igual que antes)
const MAX_ZOOM = 4
const BASE_COLOR = '#27272a' // zinc-800: fondo si la imagen tiene transparencia

type View = { z: number; x: number; y: number } // zoom y desplazamiento (px de pantalla) del centro de la imagen

/**
 * Fondo para el espacio libre al alejar: la imagen en "cover", muy desenfocada y un poco oscura.
 * Se hace achicando a 24px y agrandando en dos pasos (anda en todos los navegadores, también Safari).
 */
function blurredBackground(img: HTMLImageElement): HTMLCanvasElement {
  const step = (src: CanvasImageSource, size: number, sx = 0, sy = 0, sw?: number, sh?: number) => {
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    if (sw && sh) ctx.drawImage(src, sx, sy, sw, sh, 0, 0, size, size)
    else ctx.drawImage(src, 0, 0, size, size)
    return c
  }
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  const tiny = step(img, 24, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side)
  const out = step(step(tiny, 72), OUT)
  const ctx = out.getContext('2d')!
  ctx.globalCompositeOperation = 'destination-over' // por si la imagen era transparente
  ctx.fillStyle = BASE_COLOR
  ctx.fillRect(0, 0, OUT, OUT)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.fillRect(0, 0, OUT, OUT)
  return out
}

/**
 * Recortar una foto antes de subirla: arrastrar para encuadrar y zoom con pellizco, rueda o slider.
 * Se puede alejar hasta ver la imagen entera; el espacio libre se rellena con la misma imagen desenfocada.
 * Devuelve un JPEG cuadrado de 256px como data URL.
 */
export default function ImageCropDialog({ file, shape = 'circle', onCancel, onConfirm }: {
  file: File
  shape?: 'circle' | 'rounded'
  onCancel: () => void
  onConfirm: (dataUrl: string) => void
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [bg, setBg] = useState<{ canvas: HTMLCanvasElement; url: string } | null>(null)
  const [error, setError] = useState(false)
  const [view, setView] = useState<View>({ z: 1, x: 0, y: 0 })
  const viewRef = useRef(view) // copia para los handlers de gestos (sin esperar al render)
  const boxRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const [V] = useState(() => Math.min(300, window.innerWidth - 64)) // lado del recuadro en pantalla

  useEffect(() => {
    // `alive`: si el efecto se limpia (StrictMode monta dos veces en dev, o cambia el archivo),
    // la carga vieja se ignora. Safari dispara onerror al revocar la URL y antes eso quedaba como error.
    let alive = true
    const url = URL.createObjectURL(file)
    const i = new Image()
    i.onload = () => {
      if (!alive) return
      const canvas = blurredBackground(i)
      setError(false)
      setImg(i)
      setBg({ canvas, url: canvas.toDataURL('image/jpeg', 0.9) })
    }
    i.onerror = () => { if (alive) setError(true) }
    i.src = url
    return () => { alive = false; URL.revokeObjectURL(url) }
  }, [file])

  // Zoom 1 = la imagen cubre el recuadro. El mínimo deja verla entera y con un poco de margen.
  const base = img ? V / Math.min(img.naturalWidth, img.naturalHeight) : 1
  const minZoom = img ? (Math.min(img.naturalWidth, img.naturalHeight) / Math.max(img.naturalWidth, img.naturalHeight)) * 0.75 : 1
  const clamp = ({ z, x, y }: View): View => {
    if (!img) return { z, x, y }
    const zz = Math.min(MAX_ZOOM, Math.max(minZoom, z))
    const s = base * zz
    // Si la imagen es más grande que el recuadro, no se puede ver más allá de su borde;
    // si es más chica, no se puede sacar del recuadro.
    const mx = Math.abs(img.naturalWidth * s - V) / 2
    const my = Math.abs(img.naturalHeight * s - V) / 2
    return { z: zz, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) }
  }
  const update = (fn: (v: View) => View) => {
    const next = clamp(fn(viewRef.current))
    viewRef.current = next
    setView(next)
  }

  // Rueda del mouse: listener nativo para poder evitar el scroll de la página
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      update((v) => ({ ...v, z: v.z * Math.exp(-e.deltaY * 0.002) }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const ps = pointers.current
    const prev = ps.get(e.pointerId)
    if (!prev) return
    const others = [...ps.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
    const now = { x: e.clientX, y: e.clientY }
    if (others.length === 0) {
      // Un dedo / mouse: mover
      update((v) => ({ ...v, x: v.x + now.x - prev.x, y: v.y + now.y - prev.y }))
    } else {
      // Dos dedos: pellizco
      const o = others[0]
      const d0 = Math.hypot(prev.x - o.x, prev.y - o.y)
      const d1 = Math.hypot(now.x - o.x, now.y - o.y)
      if (d0 > 0) update((v) => ({ ...v, z: v.z * (d1 / d0) }))
    }
    ps.set(e.pointerId, now)
  }
  const onPointerUp = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId) }

  // Posición de la imagen en el recuadro (px de pantalla)
  const s = base * view.z
  const w = img ? img.naturalWidth * s : 0
  const h = img ? img.naturalHeight * s : 0
  const left = V / 2 - w / 2 + view.x
  const top = V / 2 - h / 2 + view.y

  const confirm = () => {
    if (!img || !bg) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = OUT
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bg.canvas, 0, 0, OUT, OUT)
    // Lo mismo que se ve en pantalla, escalado a 256px (sin recortes fuera de la imagen: anda igual en Safari)
    const k = OUT / V
    ctx.drawImage(img, left * k, top * k, w * k, h * k)
    onConfirm(canvas.toDataURL('image/jpeg', 0.85))
  }

  const round = shape === 'circle' ? 'rounded-full' : 'rounded-[22%]'

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="card w-full max-w-sm space-y-4 bg-zinc-900">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Ajustar foto</h3>
          <button className="text-zinc-400 hover:text-zinc-100" onClick={onCancel} aria-label="Cancelar">✕</button>
        </div>
        {error ? (
          <p className="text-sm text-red-300">No pudimos abrir esta imagen. Probá con otra foto o exportala como JPG.</p>
        ) : (
          <>
            <div ref={boxRef} className="relative mx-auto cursor-grab touch-none select-none overflow-hidden bg-zinc-800 active:cursor-grabbing"
              style={{ width: V, height: V }}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              {bg && <img src={bg.url} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full max-w-none" />}
              {img && (
                <img src={img.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none"
                  style={{ width: w, height: h, left, top }} />
              )}
              {/* Cómo se va a ver: fuera de la forma queda oscurecido */}
              <div aria-hidden className={`pointer-events-none absolute inset-0 ${round}`} style={{ boxShadow: '0 0 0 9999px rgba(9,9,11,0.6)' }} />
            </div>
            <div className="flex items-center gap-3">
              <button type="button" className="btn-ghost px-2.5 py-1" aria-label="Alejar" onClick={() => update((v) => ({ ...v, z: v.z - 0.25 }))}>−</button>
              <input type="range" min={minZoom} max={MAX_ZOOM} step={0.01} value={view.z} aria-label="Zoom"
                onChange={(e) => update((v) => ({ ...v, z: Number(e.target.value) }))}
                className="border-0 bg-transparent p-0 accent-lime-400" />
              <button type="button" className="btn-ghost px-2.5 py-1" aria-label="Acercar" onClick={() => update((v) => ({ ...v, z: v.z + 0.25 }))}>+</button>
            </div>
            <p className="text-center text-xs text-zinc-500">Arrastrá para encuadrar · pellizcá o usá el zoom</p>
          </>
        )}
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={onCancel}>Cancelar</button>
          <button className="btn-primary flex-1" onClick={confirm} disabled={!img || !bg}>Usar foto</button>
        </div>
      </div>
    </div>
  )
}
