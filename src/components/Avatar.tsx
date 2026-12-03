const API_BASE = import.meta.env.VITE_API_URL ?? '/api'

/**
 * Foto o iniciales. `url` puede ser relativa a la API o externa (Google).
 * shape="rounded" (cuadrado redondeado) para grupos; círculo para personas.
 */
export default function Avatar({ url, name, size = 32, shape = 'circle' }: {
  url?: string | null; name: string; size?: number; shape?: 'circle' | 'rounded'
}) {
  const round = shape === 'rounded' ? 'rounded-[22%]' : 'rounded-full'
  const src = url ? (url.startsWith('/') ? API_BASE + url : url) : null
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  return src ? (
    <img src={src} alt={name} referrerPolicy="no-referrer" width={size} height={size}
      className={`shrink-0 object-cover ${round}`} style={{ width: size, height: size }} />
  ) : (
    <span className={`inline-flex shrink-0 items-center justify-center bg-zinc-700 font-bold text-zinc-200 ${round}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials}
    </span>
  )
}
