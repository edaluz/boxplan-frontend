import { useState } from 'react'

/** Una opción entre varias que se recuerda en este dispositivo (ej. vista Día / Semana). */
export function usePersistedChoice<T extends string>(key: string, values: readonly T[], fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return values.find((v) => v === saved) ?? fallback
    } catch { return fallback }
  })
  const set = (v: T) => {
    setValue(v)
    try { localStorage.setItem(key, v) } catch { /* noop */ }
  }
  return [value, set] as const
}
