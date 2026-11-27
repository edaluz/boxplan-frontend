import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, currentUserId, unwrap } from '../api/client'
import { notesKey, type Note } from '../lib/useNotes'
import Avatar from './Avatar'
import ErrorText from './ErrorText'
import { membersKey } from './MembersPanel'

/** Nota privada del coach, vista del alumno. */
export function AthleteNote({ note }: { note?: Note }) {
  if (!note) return null
  return (
    <div className="mt-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm">
      <p className="text-xs font-semibold text-amber-300">💬 Nota de {note.authorName} para vos</p>
      <p className="mt-0.5 whitespace-pre-wrap text-zinc-100">{note.text}</p>
    </div>
  )
}

/** Comentarios privados por alumno en un bloque (vista del coach). */
export function CoachBlockNotes({ groupId, blockId, notes }: { groupId: string; blockId: string; notes: Note[] }) {
  const qc = useQueryClient()
  const me = currentUserId()
  const [open, setOpen] = useState(false)
  const [athleteId, setAthleteId] = useState('')
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<string | null>(null)

  const members = useQuery({
    queryKey: membersKey(groupId),
    queryFn: () => unwrap(api.GET('/groups/{id}/members', { params: { path: { id: groupId } } })),
    enabled: open,
  })
  const save = useMutation({
    mutationFn: (v: { athleteId: string; text: string }) =>
      unwrap(api.PUT('/blocks/{id}/notes/{athleteId}', {
        params: { path: { id: blockId, athleteId: v.athleteId } }, body: { text: v.text },
      })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: notesKey(groupId) })
      setAthleteId(''); setText(''); setEditing(null)
    },
  })
  const remove = useMutation({
    mutationFn: (aid: string) =>
      unwrap(api.DELETE('/blocks/{id}/notes/{athleteId}', { params: { path: { id: blockId, athleteId: aid } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: notesKey(groupId) }),
  })

  const withNote = new Set(notes.map((n) => n.athleteId))
  const candidates = (members.data ?? []).filter((m) => m.userId !== me && !withNote.has(m.userId))

  return (
    <div className="mt-2">
      <button className="text-xs text-zinc-400 underline hover:text-zinc-200" onClick={() => setOpen(!open)}>
        💬 {open ? 'Ocultar comentarios' : notes.length ? `Comentarios (${notes.length})` : 'Comentar a un alumno'}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg bg-zinc-900 p-2">
          {notes.map((n) => (
            <div key={n.id} className="flex items-start gap-2 text-sm">
              <Avatar url={n.athleteAvatarUrl} name={n.athleteName} size={24} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-300">Para {n.athleteName}</p>
                {editing === n.athleteId ? (
                  <form className="mt-1 space-y-1" onSubmit={(e) => { e.preventDefault(); save.mutate({ athleteId: n.athleteId, text }) }}>
                    <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
                    <div className="flex gap-2">
                      <button className="btn-primary px-2 py-1 text-xs" disabled={!text.trim() || save.isPending}>Guardar</button>
                      <button type="button" className="text-xs text-zinc-400" onClick={() => { setEditing(null); setText('') }}>Cancelar</button>
                    </div>
                  </form>
                ) : (
                  <p className="whitespace-pre-wrap text-zinc-100">{n.text}</p>
                )}
              </div>
              {editing !== n.athleteId && (
                <span className="flex shrink-0 gap-1">
                  <button className="px-1 text-xs text-zinc-400 hover:text-zinc-100" title="Editar"
                    onClick={() => { setEditing(n.athleteId); setText(n.text) }}>✎</button>
                  <button className="px-1 text-xs text-zinc-500 hover:text-red-300" title="Borrar"
                    onClick={() => confirm(`¿Borrar el comentario para ${n.athleteName}?`) && remove.mutate(n.athleteId)}>✕</button>
                </span>
              )}
            </div>
          ))}

          {!editing && (
            <form className="space-y-1 border-t border-zinc-800 pt-2" onSubmit={(e) => { e.preventDefault(); save.mutate({ athleteId, text }) }}>
              <select value={athleteId} onChange={(e) => setAthleteId(e.target.value)} disabled={members.isLoading}>
                <option value="">{members.isLoading ? 'Cargando alumnos…' : 'Elegí un alumno…'}</option>
                {candidates.map((m) => <option key={m.userId} value={m.userId}>{m.name}{m.role === 'COACH' ? ' (coach)' : ''}</option>)}
              </select>
              <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Comentario privado: solo lo ve ese alumno" />
              <button className="btn-primary w-full py-1.5 text-sm" disabled={!athleteId || !text.trim() || save.isPending}>Guardar comentario</button>
            </form>
          )}
          <ErrorText error={save.error ?? remove.error ?? members.error} />
        </div>
      )}
    </div>
  )
}
