import { useEffect, useState } from 'react'
import { addDays, fromYmd, startOfWeek, today, toYmd } from '../lib/dates'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/**
 * Calendario mensual (lunes primero). `busy` marca con un punto los días ocupados;
 * `weekMode` resalta la semana completa del día elegido.
 */
export default function MiniCalendar({ value, onChange, busy, events, weekMode = false, onMonthChange }: {
  value: string
  onChange: (date: string) => void
  busy?: Set<string>
  /** Días de competencia (fecha → nombre): se marcan en dorado */
  events?: Map<string, string>
  weekMode?: boolean
  /** Avisa el rango visible (para pedir los días ocupados) */
  onMonthChange?: (from: string, to: string) => void
}) {
  const [month, setMonth] = useState(() => monthOf(value || today()))
  // Si cambian la fecha a mano, el calendario salta a ese mes
  useEffect(() => { if (value) setMonth(monthOf(value)) }, [value])

  const gridStart = startOfWeek(month)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  useEffect(() => { onMonthChange?.(cells[0], cells[41]) }, [month]) // eslint-disable-line react-hooks/exhaustive-deps

  const monthIdx = fromYmd(month).getMonth()
  const selWeek = weekMode && value ? startOfWeek(value) : null
  const title = fromYmd(month).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })

  const shift = (n: number) => {
    const d = fromYmd(month)
    d.setMonth(d.getMonth() + n)
    setMonth(toYmd(d))
  }

  return (
    <div className="rounded-lg border border-zinc-800 p-2">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" className="rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-800" onClick={() => shift(-1)} aria-label="Mes anterior">←</button>
        <span className="text-sm font-semibold first-letter:uppercase">{title}</span>
        <button type="button" className="rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-800" onClick={() => shift(1)} aria-label="Mes siguiente">→</button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-zinc-500">
        {WEEKDAYS.map((d, i) => <span key={i} className="py-1">{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((d) => {
          const inMonth = fromYmd(d).getMonth() === monthIdx
          const selected = weekMode ? selWeek === startOfWeek(d) : d === value
          const isToday = d === today()
          const event = events?.get(d)
          return (
            <button key={d} type="button" onClick={() => onChange(d)} title={event ? `🏆 ${event}` : undefined}
              className={`relative mx-auto flex h-9 w-full items-center justify-center text-sm transition
                ${weekMode ? '' : 'rounded-full'}
                ${selected ? 'bg-lime-400 font-bold text-zinc-950' : 'hover:bg-zinc-800'}
                ${!selected && !inMonth ? 'text-zinc-600' : ''}
                ${!selected && isToday ? 'font-bold text-lime-300' : ''}
                ${!selected && event ? 'rounded-full bg-amber-400/20 font-semibold text-amber-200 ring-1 ring-amber-400' : ''}`}>
              {fromYmd(d).getDate()}
              {event ? (
                <span className="absolute -top-1 right-0 text-[10px] leading-none" aria-hidden>🏆</span>
              ) : busy?.has(d) && (
                <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected ? 'bg-zinc-950' : 'bg-amber-400'}`} />
              )}
            </button>
          )
        })}
      </div>
      {busy && (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          <span className="flex items-center gap-1"><span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" /> planificado</span>
          {events && <span>🏆 competencia</span>}
        </p>
      )}
    </div>
  )
}

const monthOf = (d: string) => d.slice(0, 8) + '01'
