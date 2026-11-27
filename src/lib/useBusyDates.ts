import { useState } from 'react'
import { useWorkouts } from './useWorkouts'

/** Días con planificación (y de evento) del grupo en el rango visible del calendario. */
export function useBusyDates(groupId: string) {
  const [range, setRangeState] = useState<[string, string] | null>(null)
  const q = useWorkouts(groupId, range?.[0] ?? '', range?.[1] ?? '', !!range)
  const dates = new Set((q.data ?? []).map((w) => w.date))
  const events = new Map((q.data ?? []).filter((w) => w.eventName).map((w) => [w.date, w.eventName!]))
  const setRange = (from: string, to: string) =>
    setRangeState((r) => (r && r[0] === from && r[1] === to ? r : [from, to]))
  return { dates, events, setRange }
}
