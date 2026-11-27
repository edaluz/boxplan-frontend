/** Cartel dorado de día de competencia/evento. */
export default function EventBanner({ name }: { name: string }) {
  return (
    <p className="flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-400/15 px-3 py-2 text-sm font-semibold text-amber-200">
      <span aria-hidden>🏆</span>{name}
    </p>
  )
}

/** Clases del día según sea evento. */
export const eventDayClass = 'border-amber-400/80 bg-amber-400/5'
