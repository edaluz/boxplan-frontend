import { currentUserId } from '../api/client'
import BlockView from '../components/BlockView'
import EventBanner from '../components/EventBanner'
import DaySummary from '../components/DaySummary'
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
export default function AthleteDay({ groupId, date, onDateChange, hideAfter }: {
  groupId: string
  /** Fecha que se está mirando (compartida con "Planificar" si es coach). */
  date: string
  onDateChange: (date: string) => void
  /** Alumno con la semana siguiente oculta: lo posterior a esta fecha todavía no está publicado. */
  hideAfter?: string
}) {
  const [mode, setMode] = usePersistedChoice<ViewMode>('boxplan.athleteView', VIEW_MODE_VALUES, 'day')
  const day = date
  const setDay = onDateChange

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Segmented value={mode} onChange={setMode} options={VIEW_MODES} />
      {mode === 'day'
        ? <DayView groupId={groupId} day={day} setDay={setDay} hidden={!!hideAfter && day > hideAfter} />
        : <WeekView groupId={groupId} day={day} setDay={setDay} onPickDay={(d) => { setDay(d); setMode('day') }}
            hidden={!!hideAfter && startOfWeek(day) > hideAfter} />}
    </div>
  )
}

/** La nota para mí en ese bloque (al coach la API le manda las de todos los alumnos). */
const myNote = (notes: ReturnType<typeof useNotes>['data'], blockId: string) => {
  const me = currentUserId()
  return notes?.find((n) => n.blockId === blockId && n.athleteId === me)
}

/** Semana que el coach todavía no muestra a los alumnos. */
function NotPublished({ title }: { title: string }) {
  return (
    <div className="card space-y-1 text-center">
      <p className="text-2xl" aria-hidden>🔒</p>
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-zinc-400">Tu coach muestra la planificación semana a semana: la próxima aparece el lunes.</p>
    </div>
  )
}

function DayView({ groupId, day, setDay, hidden }: {
  groupId: string; day: string; setDay: (d: string) => void; hidden: boolean
}) {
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
      {!hidden && q.data?.length === 0 && <p className="card text-center text-zinc-400">No hay planificación para este día.</p>}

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
      {hidden && (
        <NotPublished title={q.data?.some((w) => w.eventName)
          ? 'El detalle de este día todavía no está publicado'
          : 'Este día todavía no está publicado'} />
      )}
    </>
  )
}

function WeekView({ groupId, day, setDay, onPickDay, hidden }: {
  groupId: string
  day: string
  setDay: (d: string) => void
  onPickDay: (day: string) => void
  hidden: boolean
}) {
  const weekStart = startOfWeek(day)
  const weekEnd = addDays(weekStart, 6)
  const q = useWorkouts(groupId, weekStart, weekEnd)
  const notes = useNotes(groupId, weekStart, weekEnd)
  const pins = useAnnouncements(groupId, weekStart, weekEnd)
  const weekPin = weekAnnouncement(pins.data, weekStart)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => setDay(addDays(day, -7))}>←</button>
        <button className="text-center" onClick={() => setDay(today())}>
          <p className="font-bold">{weekStart === startOfWeek(today()) ? 'Esta semana' : 'Semana'}</p>
          <p className="text-xs text-zinc-400">
            {formatDay(weekStart, { day: 'numeric', month: 'short' })} – {formatDay(weekEnd, { day: 'numeric', month: 'short' })}
          </p>
        </button>
        <div className="flex gap-2">
          <CalendarToggle groupId={groupId} value={weekStart} weekMode onPick={setDay} />
          <button className="btn-ghost" onClick={() => setDay(addDays(day, 7))}>→</button>
        </div>
      </div>

      {weekPin && <PinnedMessage announcement={weekPin} label="Mensaje de la semana" />}
      {q.isLoading && <p className="text-zinc-400">Cargando…</p>}
      <ErrorText error={q.error} />

      {hidden && <NotPublished title="Esta semana todavía no está publicada" />}
      {/* Resumen por día: se lee de un vistazo en el celu; tocar un día abre el detalle */}
      {q.data && (
        <ul className="space-y-2">
          {/* Semana no publicada: solo los días de competencia, para estar al tanto */}
          {days.filter((d) => !hidden || q.data.some((w) => w.date === d && w.eventName)).map((d) => {
            const workouts = q.data.filter((w) => w.date === d)
            const noteCount = workouts.flatMap((w) => w.blocks).filter((b) => myNote(notes.data, b.id)).length
            return (
              <DaySummary key={d} date={d} workouts={workouts} pin={dayAnnouncement(pins.data, d)} onOpen={() => onPickDay(d)}
                note={noteCount ? (noteCount === 1 ? 'Tenés una nota del coach' : `Tenés ${noteCount} notas del coach`) : undefined} />
            )
          })}
        </ul>
      )}
    </>
  )
}
