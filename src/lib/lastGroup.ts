import { useEffect } from 'react'

const KEY = 'boxplan.lastGroup'

/**
 * Grupo "actual": el último que abriste. La bottom bar lleva "Inicio" y "Miembros" ahí.
 * Al volver a "Mis grupos" se olvida (ya no estás dentro de ninguno).
 */
export function lastGroupId(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}

export function useForgetGroup() {
  useEffect(() => {
    try { localStorage.removeItem(KEY) } catch { /* noop */ }
  }, [])
}

export function useRememberGroup(groupId: string | undefined) {
  useEffect(() => {
    if (!groupId) return
    try { localStorage.setItem(KEY, groupId) } catch { /* noop */ }
  }, [groupId])
}
