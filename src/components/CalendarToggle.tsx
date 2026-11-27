import { useState } from 'react'
import { useBusyDates } from '../lib/useBusyDates'
import MiniCalendar from './MiniCalendar'

/** Botón "📅" que abre el calendario del mes con días planificados y competencias. */
export default function CalendarToggle({ groupId, value, onPick, weekMode = false, align = 'right' }: {
  groupId: string
  value: string
  onPick: (date: string) => void
  weekMode?: boolean
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const busy = useBusyDates(groupId)
  return (
    <div className="relative">
      <button type="button" className={open ? 'btn-primary' : 'btn-ghost'} onClick={() => setOpen(!open)}
        aria-label="Calendario" title="Calendario">📅</button>
      {open && (
        <div className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full z-20 mt-2 w-72 rounded-lg bg-zinc-900 shadow-2xl shadow-black/60`}>
          <MiniCalendar value={value} weekMode={weekMode} busy={busy.dates} events={busy.events} onMonthChange={busy.setRange}
            onChange={(d) => { onPick(d); setOpen(false) }} />
        </div>
      )}
    </div>
  )
}
