import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, unwrap, type Block, type Workout } from '../api/client'
import { AnnouncementEditor, dayAnnouncement, useAnnouncements, weekAnnouncement } from '../components/Announcements'
import BlockView from '../components/BlockView'
import { CopyWeekDialog, DuplicateDayDialog } from '../components/CopyDialogs'
import DragHandle from '../components/DragHandle'
import EventBanner, { eventDayClass } from '../components/EventBanner'
import CalendarToggle from '../components/CalendarToggle'
import ErrorText from '../components/ErrorText'
import Ranking from '../components/Ranking'
import { CoachBlockNotes } from '../components/BlockNotes'
import { useNotes } from '../lib/useNotes'
import WorkoutEditor from '../components/WorkoutEditor'
import { addDays, formatDay, startOfWeek, today } from '../lib/dates'
import { useWorkouts, workoutsKey } from '../lib/useWorkouts'
import { usePersistedChoice } from '../lib/usePersistedChoice'
import Segmented from '../components/Segmented'
import DaySummary from '../components/DaySummary'
import { useMediaQuery } from '../lib/useMediaQuery'
import { VIEW_MODE_VALUES, VIEW_MODES, type ViewMode } from '../lib/viewModes'

const DAY_PREFIX = 'day:'

/** Primero los bloques bajo el puntero; si no hay, el día; si no, el más cercano. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const blocks = hits.filter((h) => !String(h.id).startsWith(DAY_PREFIX))
  if (blocks.length) return blocks
  if (hits.length) return hits
  return closestCenter(args)
}

export default function CoachWeek({ groupId, date, onDateChange }: {
  groupId: string
  /** Fecha que se está mirando (compartida con "Entrenar"). */
  date: string
  onDateChange: (date: string) => void
}) {
  const qc = useQueryClient()
  // Planificar por semana (grilla) o por día (uno solo, más cómodo en el celu)
  const [mode, setMode] = usePersistedChoice<ViewMode>('boxplan.coachPlanView', VIEW_MODE_VALUES, 'week')
  const anchor = date
  const setAnchor = onDateChange
  const weekStart = startOfWeek(anchor)
  const weekEnd = addDays(weekStart, 6)
  const [from, to] = mode === 'week' ? [weekStart, weekEnd] : [anchor, anchor]
  const step = mode === 'week' ? 7 : 1
  const wide = useMediaQuery('(min-width: 768px)')
  const compact = mode === 'week' && !wide
  const isCurrent = mode === 'week' ? weekStart === startOfWeek(today()) : anchor === today()
  const periodLabel = mode === 'week'
    ? `${formatDay(weekStart, { day: 'numeric', month: 'short' })} – ${formatDay(weekEnd, { day: 'numeric', month: 'short' })}`
    : formatDay(anchor)
  const q = useWorkouts(groupId, from, to)
  const notes = useNotes(groupId, from, to)
  const pins = useAnnouncements(groupId, from, to)
  const [editing, setEditing] = useState<{ date: string; workout?: Workout } | null>(null)
  const [openRanking, setOpenRanking] = useState<string | null>(null)
  const [duplicating, setDuplicating] = useState<Workout | null>(null)
  const [copyingWeek, setCopyingWeek] = useState(false)
  const [activeBlock, setActiveBlock] = useState<Block | null>(null)
  const [overDate, setOverDate] = useState<string | null>(null)

  const days = mode === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)) : [anchor]
  // La API devuelve array: puede haber más de uno por día en el futuro (RFC §9)
  const byDate = new Map<string, Workout[]>()
  q.data?.forEach((w) => byDate.set(w.date, [...(byDate.get(w.date) ?? []), w]))
  const blocksOf = (date: string) => (byDate.get(date) ?? []).flatMap((w) => w.blocks)

  const rangeKey = [...workoutsKey(groupId), from, to]
  const move = useMutation({
    mutationFn: (v: { blockId: string; date: string; index: number }) =>
      unwrap(api.POST('/blocks/{id}/move', { params: { path: { id: v.blockId } }, body: { date: v.date, index: v.index } })),
    onSettled: () => qc.invalidateQueries({ queryKey: workoutsKey(groupId) }),
  })

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const dateOf = (id: string | number | undefined, data?: { date?: string }) =>
    id == null ? null : String(id).startsWith(DAY_PREFIX) ? String(id).slice(DAY_PREFIX.length) : data?.date ?? null

  const onDragStart = (e: DragStartEvent) => {
    const date = e.active.data.current?.date as string
    setActiveBlock(blocksOf(date).find((b) => b.id === e.active.id) ?? null)
  }
  const onDragOver = (e: DragOverEvent) => setOverDate(dateOf(e.over?.id, e.over?.data.current))

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveBlock(null)
    setOverDate(null)
    if (!over) return
    const fromDate = active.data.current?.date as string
    const toDate = dateOf(over.id, over.data.current)
    if (!toDate) return
    const target = blocksOf(toDate).filter((b) => b.id !== active.id)
    const overIndex = target.findIndex((b) => b.id === over.id)
    let index = overIndex === -1 ? target.length : overIndex
    // En el mismo día, si se suelta sobre un bloque de más abajo, va después de él
    if (fromDate === toDate && overIndex !== -1) {
      const from = blocksOf(fromDate).findIndex((b) => b.id === active.id)
      const to = blocksOf(toDate).findIndex((b) => b.id === over.id)
      if (from === to) return
      index = to
    }
    if (fromDate === toDate && overIndex === -1 && blocksOf(fromDate).at(-1)?.id === active.id) return

    // Actualización optimista: el bloque aparece ya en su lugar nuevo
    qc.setQueryData<Workout[]>(rangeKey, (old) => {
      if (!old) return old
      const moved = old.flatMap((w) => w.blocks).find((b) => b.id === active.id)
      if (!moved) return old
      let list = old.map((w) => ({ ...w, blocks: w.blocks.filter((b) => b.id !== active.id) }))
      if (!list.some((w) => w.date === toDate)) {
        list.push({ id: `tmp-${toDate}`, groupId, date: toDate, title: null, eventName: null, createdById: '', createdAt: '', updatedAt: '', blocks: [] })
      }
      list = list.map((w) => {
        if (w.date !== toDate) return w
        const blocks = [...w.blocks]
        blocks.splice(Math.min(index, blocks.length), 0, moved)
        return { ...w, blocks }
      })
      return list.filter((w) => w.blocks.length > 0 || w.eventName).sort((a, b) => a.date.localeCompare(b.date))
    })
    move.mutate({ blockId: String(active.id), date: toDate, index })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={mode} onChange={setMode} options={VIEW_MODES} />
        {/* Entre las flechas va lo que estás viendo; "Ir a hoy" es una acción aparte */}
        <div className="flex items-center gap-1">
          <button className="btn-ghost" aria-label={mode === 'week' ? 'Semana anterior' : 'Día anterior'}
            onClick={() => setAnchor(addDays(anchor, -step))}>←</button>
          <p className="min-w-48 px-2 text-center font-bold first-letter:uppercase">
            {periodLabel}
            {isCurrent && <span className="ml-2 text-xs font-semibold text-lime-400">{mode === 'week' ? 'ESTA SEMANA' : 'HOY'}</span>}
          </p>
          <button className="btn-ghost" aria-label={mode === 'week' ? 'Semana siguiente' : 'Día siguiente'}
            onClick={() => setAnchor(addDays(anchor, step))}>→</button>
        </div>
        <CalendarToggle groupId={groupId} value={mode === 'week' ? weekStart : anchor} weekMode={mode === 'week'} align="left" onPick={setAnchor} />
        {!isCurrent && (
          <button className="btn-ghost" onClick={() => setAnchor(today())}>{mode === 'week' ? 'Ir a esta semana' : 'Ir a hoy'}</button>
        )}
        {mode === 'week' && (
          <button className="btn-ghost ml-auto" disabled={!q.data?.length} onClick={() => setCopyingWeek(true)}>⧉ Copiar semana</button>
        )}
      </div>
      <ErrorText error={q.error ?? move.error} />
      <AnnouncementEditor key={`w-${weekStart}`} groupId={groupId} scope="WEEK" date={weekStart}
        existing={weekAnnouncement(pins.data, weekStart)} label="Mensaje de la semana" addLabel="Fijar mensaje para toda la semana" />

      {compact ? (
        // En el celu la grilla queda larguísima: resumen por día y se toca para planificar ese día
        <>
          {q.isLoading && <p className="text-zinc-400">Cargando…</p>}
          {q.data && (
            <ul className="space-y-2">
              {days.map((d) => {
                const comments = (notes.data ?? []).filter((n) => blocksOf(d).some((b) => b.id === n.blockId)).length
                return (
                  <DaySummary key={d} date={d} workouts={byDate.get(d) ?? []} pin={dayAnnouncement(pins.data, d)}
                    onOpen={() => { setAnchor(d); setMode('day') }}
                    note={comments ? `${comments} ${comments === 1 ? 'comentario' : 'comentarios'} a alumnos` : undefined}
                    emptyAction={<button className="btn-ghost px-2 py-1 text-xs" onClick={() => setEditing({ date: d })}>+ Planificar</button>} />
                )
              })}
            </ul>
          )}
        </>
      ) : (
        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragOver={onDragOver}
          onDragEnd={onDragEnd} onDragCancel={() => { setActiveBlock(null); setOverDate(null) }}>
          <div className={mode === 'week' ? 'grid gap-3 md:grid-cols-2 lg:grid-cols-3' : 'mx-auto max-w-2xl'}>
            {days.map((d) => {
              const workouts = byDate.get(d) ?? []
              const dropTarget = !!activeBlock && overDate === d
              const event = workouts.find((w) => w.eventName)?.eventName
              return (
                <DayColumn key={d} date={d} highlight={dropTarget} event={!!event}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold capitalize">
                      {mode === 'week' ? (
                        <button type="button" className="capitalize hover:text-lime-300" title="Ver solo este día"
                          onClick={() => { setAnchor(d); setMode('day') }}>
                          {formatDay(d, { weekday: 'long', day: 'numeric' })}
                        </button>
                      ) : formatDay(d, { weekday: 'long', day: 'numeric' })}
                    </h3>
                    {workouts.length === 0 && (
                      <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setEditing({ date: d })}>+ Planificar</button>
                    )}
                  </div>
                  <AnnouncementEditor key={`d-${d}`} groupId={groupId} scope="DAY" date={d}
                    existing={dayAnnouncement(pins.data, d)} label="Mensaje del día" addLabel="Fijar mensaje del día" />
                  {event && <EventBanner name={event} />}
                  {q.isLoading && <p className="text-sm text-zinc-500">…</p>}
                  {workouts.map((w) => (
                    <div key={w.id} className="flex items-center justify-between">
                      <p className="font-semibold text-lime-300">{w.title || (!w.eventName && <span className="font-normal text-zinc-500">Planificación</span>)}</p>
                      {!w.id.startsWith('tmp-') && (
                        <div className="flex gap-1">
                          <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setDuplicating(w)}>Duplicar</button>
                          <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setEditing({ date: d, workout: w })}>Editar</button>
                        </div>
                      )}
                    </div>
                  ))}
                  <SortableContext items={blocksOf(d).map((b) => b.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                      {blocksOf(d).map((b) => (
                        <SortableBlock key={b.id} block={b} date={d}>
                          {b.scoreType && (
                            <button className="mt-2 text-xs text-zinc-400 underline hover:text-zinc-200"
                              onClick={() => setOpenRanking(openRanking === b.id ? null : b.id)}>
                              {openRanking === b.id ? 'Ocultar scores' : 'Ver scores'}
                            </button>
                          )}
                          {openRanking === b.id && <div className="mt-2"><Ranking blockId={b.id} /></div>}
                          <CoachBlockNotes groupId={groupId} blockId={b.id} notes={(notes.data ?? []).filter((n) => n.blockId === b.id)} />
                        </SortableBlock>
                      ))}
                    </div>
                  </SortableContext>
                  {blocksOf(d).length === 0 && dropTarget && (
                    <p className="rounded-xl border-2 border-dashed border-lime-400/50 py-4 text-center text-sm text-lime-300">Soltá acá</p>
                  )}
                </DayColumn>
              )
            })}
          </div>
          <DragOverlay>
            {activeBlock && <div className="rotate-1 opacity-90 shadow-2xl"><BlockView block={activeBlock} /></div>}
          </DragOverlay>
        </DndContext>
      )}

      {duplicating && <DuplicateDayDialog workout={duplicating} onClose={() => setDuplicating(null)} />}
      {copyingWeek && (
        <CopyWeekDialog groupId={groupId} weekStart={weekStart} onClose={() => setCopyingWeek(false)} onGoToWeek={setAnchor} />
      )}
      {editing && (
        <WorkoutEditor groupId={groupId} date={editing.date} workout={editing.workout} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

/** Día como zona donde soltar bloques (también si está vacío). */
function DayColumn({ date, highlight, event, children }: { date: string; highlight: boolean; event: boolean; children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: DAY_PREFIX + date })
  return (
    <section ref={setNodeRef}
      className={`card space-y-3 transition ${highlight ? 'border-lime-400 bg-lime-400/5' : event ? eventDayClass : date === today() ? 'border-lime-400/50' : ''}`}>
      {children}
    </section>
  )
}

function SortableBlock({ block, date, children }: { block: Block; date: string; children?: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: block.id, data: { date } })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'opacity-30' : ''}>
      <BlockView block={block}
        handle={<DragHandle attributes={attributes} listeners={listeners} setRef={setActivatorNodeRef} />}>
        {children}
      </BlockView>
    </div>
  )
}
