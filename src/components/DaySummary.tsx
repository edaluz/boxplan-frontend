import type { Workout } from '../api/client'
import { BLOCK_TYPE_LABEL } from '../lib/blockTypes'
import { formatDay, today } from '../lib/dates'
import type { Announcement } from './Announcements'
import { eventDayClass } from './EventBanner'

/**
 * Un día de la semana resumido (va dentro de un <ul>): cuántas actividades, de qué tipo,
 * evento y mensaje fijado. Se lee de un vistazo en el celu; tocarlo abre el detalle del día.
 */
export default function DaySummary({ date, workouts, pin, note, onOpen, emptyAction }: {
  date: string
  workouts: Workout[]
  pin?: Announcement
  /** Línea extra, ej. "Tenés una nota del coach". */
  note?: string
  onOpen: () => void
  /** Qué mostrar a la derecha si el día está vacío (por defecto "Sin planificación"). */
  emptyAction?: React.ReactNode
}) {
  const blocks = workouts.flatMap((w) => w.blocks)
  const isToday = date === today()
  const event = workouts.find((w) => w.eventName)?.eventName
  const title = workouts.map((w) => w.title).filter(Boolean).join(' · ')
  const dayName = (
    <span className="capitalize">
      {formatDay(date, { weekday: 'long', day: 'numeric' })}
      {isToday && <span className="ml-2 text-xs font-semibold text-lime-400">HOY</span>}
    </span>
  )

  if (!blocks.length && !pin && !event) {
    return (
      <li className="flex items-center justify-between gap-2 rounded-lg border border-zinc-900 px-4 py-2 text-sm text-zinc-500">
        {dayName}
        {emptyAction ?? <span>Sin planificación</span>}
      </li>
    )
  }

  return (
    <li>
      <button type="button" onClick={onOpen}
        className={`card block w-full space-y-1.5 text-left transition hover:border-zinc-600 ${event ? eventDayClass : isToday ? 'border-lime-400/50' : ''}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">{dayName}</span>
          <span className="flex shrink-0 items-center gap-2 text-sm text-zinc-400">
            {blocks.length > 0 && `${blocks.length} ${blocks.length === 1 ? 'actividad' : 'actividades'}`}
            <span aria-hidden className="text-lg leading-none text-zinc-500">›</span>
          </span>
        </div>
        {event && <p className="text-sm font-semibold text-amber-200"><span aria-hidden>🏆 </span>{event}</p>}
        {title && <p className="truncate text-sm font-semibold text-lime-300">{title}</p>}
        {blocks.length > 0 && (
          <p className="truncate text-xs text-zinc-400">{blocks.map((b) => BLOCK_TYPE_LABEL[b.type]).join(' · ')}</p>
        )}
        {pin && (
          <p className="line-clamp-2 rounded-md bg-sky-400/10 px-2 py-1 text-sm text-sky-100">
            <span aria-hidden>📌 </span>{pin.text}
          </p>
        )}
        {note && <p className="text-xs font-semibold text-amber-300"><span aria-hidden>💬 </span>{note}</p>}
      </button>
    </li>
  )
}
