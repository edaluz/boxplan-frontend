import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import ErrorText from './ErrorText'

export type Announcement = components['schemas']['AnnouncementDto']
export const announcementsKey = (groupId: string) => ['announcements', groupId]

/** Mensajes fijados del rango (los de semana se solapan con cualquier día de esa semana). */
export function useAnnouncements(groupId: string, from: string, to: string) {
  return useQuery({
    queryKey: [...announcementsKey(groupId), from, to],
    queryFn: () => unwrap(api.GET('/groups/{id}/announcements', { params: { path: { id: groupId }, query: { from, to } } })),
  })
}

export const weekAnnouncement = (list: Announcement[] | undefined, weekStart: string) =>
  list?.find((a) => a.scope === 'WEEK' && a.date === weekStart)
export const dayAnnouncement = (list: Announcement[] | undefined, date: string) =>
  list?.find((a) => a.scope === 'DAY' && a.date === date)

/** Mensaje fijado (solo lectura). */
export function PinnedMessage({ announcement, label, actions }: {
  announcement: Announcement; label: string; actions?: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-sky-400/40 bg-sky-400/10 px-3 py-2">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-xs font-semibold text-sky-300">📌 {label} · {announcement.authorName}</p>
        {actions}
      </div>
      <p className="mt-0.5 whitespace-pre-wrap text-sm text-zinc-100">{announcement.text}</p>
    </div>
  )
}

/** Coach: fijar / editar / quitar el mensaje de una semana o de un día. */
export function AnnouncementEditor({ groupId, scope, date, existing, label, addLabel }: {
  groupId: string
  scope: 'DAY' | 'WEEK'
  date: string
  existing?: Announcement
  label: string
  addLabel: string
}) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const done = () => { qc.invalidateQueries({ queryKey: announcementsKey(groupId) }); setEditing(false) }

  const save = useMutation({
    mutationFn: () => unwrap(api.PUT('/groups/{id}/announcements', {
      params: { path: { id: groupId } }, body: { scope, date, text: text.trim() },
    })),
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE('/groups/{id}/announcements/{announcementId}', {
      params: { path: { id: groupId, announcementId: id } },
    })),
    onSuccess: done,
  })

  if (editing) {
    return (
      <form className="space-y-2 rounded-xl border border-sky-400/40 bg-sky-400/5 p-2"
        onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <p className="text-xs font-semibold text-sky-300">📌 {label} · lo ve todo el grupo</p>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} autoFocus
          placeholder={scope === 'WEEK' ? 'Ej: Esta semana es de test, vengan descansados' : 'Ej: Mañana abrimos 8:30'} />
        <div className="flex gap-2">
          <button className="btn-primary px-3 py-1 text-sm" disabled={!text.trim() || save.isPending}>Fijar</button>
          <button type="button" className="text-sm text-zinc-400 hover:text-zinc-200" onClick={() => setEditing(false)}>Cancelar</button>
        </div>
        <ErrorText error={save.error} />
      </form>
    )
  }

  if (existing) {
    return (
      <PinnedMessage announcement={existing} label={label} actions={
        <span className="flex shrink-0 gap-1">
          <button className="px-1 text-xs text-zinc-400 hover:text-zinc-100" title="Editar"
            onClick={() => { setText(existing.text); setEditing(true) }}>✎</button>
          <button className="px-1 text-xs text-zinc-500 hover:text-red-300" title="Quitar" disabled={remove.isPending}
            onClick={() => confirm('¿Quitar el mensaje fijado?') && remove.mutate(existing.id)}>✕</button>
        </span>
      } />
    )
  }

  return (
    <button type="button" className="text-left text-xs text-sky-300/80 hover:text-sky-200"
      onClick={() => { setText(''); setEditing(true) }}>
      📌 {addLabel}
    </button>
  )
}
