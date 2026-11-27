import { useState } from 'react'
import { currentUserId } from '../api/client'
import BlockView from '../components/BlockView'
import EventBanner, { eventDayClass } from '../components/EventBanner'
import CalendarToggle from '../components/CalendarToggle'
import ErrorText from '../components/ErrorText'
import { dayAnnouncement, PinnedMessage, useAnnouncements, weekAnnouncement } from '../components/Announcements'
import BlockScores from '../components/BlockScores'
import { AthleteNote } from '../components/BlockNotes'
import { useNotes } from '../lib/useNotes'
import { addDays, formatDay, startOfWeek, today } from '../lib/dates'
import { useWorkouts } from '../lib/useWorkouts'
import { usePersistedChoice } from '../lib/usePersistedChoice'
import Segmented from '../components/Segmented'
import { VIEW_MODE_VALUES, VIEW_MODES, type ViewMode } from '../lib/viewModes'

/** Vista del alumno (y del coach en "Entrenar"): Día (cargar score) o Semana (ver la planificación). */
export default function AthleteDay({ groupId }: { groupId: string }) {
  const [mode, setMode] = usePersistedChoice<ViewMode>('boxplan.athleteView', VIEW_MODE_VALUES, 'day')
  const [day, setDay] = useState(today)

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Segmented value={mode} onChange={setMode} options={VIEW_MODES} />
      {mode === 'day'
        ? <DayView groupId={groupId} day={day} setDay={setDay} />
        : <WeekView groupId={groupId} initialDay={day} onPickDay={(d) => { setDay(d); setMode('day') }} />}
    </div>
  )
}

/** La nota para mí en ese bloque (al coach la API le manda las de todos los alumnos). */
const myNote = (notes: ReturnType<typeof useNotes>['data'], blockId: string) => {
  const me = currentUserId()
  return notes?.find((n) => n.blockId === blockId && n.athleteId === me)
}

function DayView({ groupId, day, setDay }: { groupId: string; day: string; setDay: (d: string) => void }) {
  const q = useWorkouts(groupId, day, day)
  const notes = useNotes(groupId, day, day)
  const noteFor = (blockId: string) => myNote(notes.data, blockId)
  const pins = useAnnouncements(groupId, day, day)
  const weekPin = weekAnnouncement(pins.data, startOfWeek(day))
  const dayPin = dayAnnouncement(pins.data, day)

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => setDay(addDays(day, -1))}>←</button>
        <div className="text-center">
          <p className="font-bold first-letter:uppercase">{day === today() ? 'Hoy' : formatDay(day)}</p>
          {day === today() && <p className="text-xs text-zinc-400 first-letter:uppercase">{formatDay(day)}</p>}
        </div>
        <div className="flex gap-2">
          <CalendarToggle groupId={groupId} value={day} onPick={setDay} />
          <button className="btn-ghost" onClick={() => setDay(addDays(day, 1))}>→</button>
        </div>
      </div>

      {weekPin && <PinnedMessage announcement={weekPin} label="Mensaje de la semana" />}
      {dayPin && <PinnedMessage announcement={dayPin} label="Mensaje del día" />}
      {q.isLoading && <p className="text-zinc-400">Cargando…</p>}
      <ErrorText error={q.error} />
      {q.data?.length === 0 && <p className="card text-center text-zinc-400">No hay planificación para este día.</p>}

      {q.data?.map((w) => (
        <article key={w.id} className="space-y-3">
          {w.eventName && <EventBanner name={w.eventName} />}
          {w.title && <h3 className="text-lg font-bold">{w.title}</h3>}
          {w.blocks.map((b) => (
            <BlockView key={b.id} block={b} calculator>
              <AthleteNote note={noteFor(b.id)} />
              {b.scoreType && <BlockScores blockId={b.id} scoreType={b.scoreType} />}
            </BlockView>
          ))}
        </article>
      ))}
    </>
  )
}

function WeekView({ groupId, initialDay, onPickDay }: {
  groupId: string
  initialDay: string
  onPickDay: (day: string) => void
}) {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(initialDay))
  const weekEnd = addDays(weekStart, 6)
  const q = useWorkouts(groupId, weekStart, weekEnd)
  const notes = useNotes(groupId, weekStart, weekEnd)
  const pins = useAnnouncements(groupId, weekStart, weekEnd)
  const weekPin = weekAnnouncement(pins.data, weekStart)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
        <button className="text-center" onClick={() => setWeekStart(startOfWeek(today()))}>
          <p className="font-bold">{weekStart === startOfWeek(today()) ? 'Esta semana' : 'Semana'}</p>
          <p className="text-xs text-zinc-400">
            {formatDay(weekStart, { day: 'numeric', month: 'short' })} – {formatDay(weekEnd, { day: 'numeric', month: 'short' })}
          </p>
        </button>
        <div className="flex gap-2">
          <CalendarToggle groupId={groupId} value={weekStart} weekMode onPick={(d) => setWeekStart(startOfWeek(d))} />
          <button className="btn-ghost" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
        </div>
      </div>

      {weekPin && <PinnedMessage announcement={weekPin} label="Mensaje de la semana" />}
      {q.isLoading && <p className="text-zinc-400">Cargando…</p>}
      <ErrorText error={q.error} />

      {q.data && days.map((d) => {
        const workouts = q.data.filter((w) => w.date === d)
        const isToday = d === today()
        const dayPin = dayAnnouncement(pins.data, d)
        const event = workouts.find((w) => w.eventName)?.eventName
        if (!workouts.length && !dayPin) {
          return (
            <div key={d} className="flex items-center justify-between rounded-lg border border-zinc-900 px-4 py-2 text-sm text-zinc-500">
              <span className="capitalize">{formatDay(d, { weekday: 'long', day: 'numeric' })}</span>
              <span>Sin planificación</span>
            </div>
          )
        }
        return (
          <section key={d} className={`card space-y-4 ${event ? eventDayClass : isToday ? 'border-lime-400/50' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold capitalize">
                {formatDay(d, { weekday: 'long', day: 'numeric' })}
                {isToday && <span className="ml-2 text-xs font-semibold text-lime-400">HOY</span>}
              </h3>
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => onPickDay(d)}>Ver día →</button>
            </div>
            {event && <EventBanner name={event} />}
            {dayPin && <PinnedMessage announcement={dayPin} label="Mensaje del día" />}
            {workouts.map((w) => (
              <div key={w.id} className="space-y-3">
                {w.title && <p className="font-semibold text-lime-300">{w.title}</p>}
                {w.blocks.map((b) => (
                  <BlockView key={b.id} block={b}>
                    <AthleteNote note={myNote(notes.data, b.id)} />
                  </BlockView>
                ))}
              </div>
            ))}
          </section>
        )
      })}
    </>
  )
}
