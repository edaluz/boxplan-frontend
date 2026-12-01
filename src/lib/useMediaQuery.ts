import { useSyncExternalStore } from 'react'

/** true mientras la media query se cumpla (ej. '(min-width: 768px)' = desde md de Tailwind). */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
