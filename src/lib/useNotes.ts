import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'

export type Note = components['schemas']['NoteDto']
export const notesKey = (groupId: string) => ['notes', groupId]

/** Notas del rango: el coach recibe todas; el alumno, solo las suyas. */
export function useNotes(groupId: string, from: string, to: string) {
  return useQuery({
    queryKey: [...notesKey(groupId), from, to],
    queryFn: () => unwrap(api.GET('/groups/{id}/notes', { params: { path: { id: groupId }, query: { from, to } } })),
  })
}
