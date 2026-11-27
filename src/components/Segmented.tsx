/** Selector tipo pestañas: Día / Semana, Planificar / Entrenar. */
export default function Segmented<T extends string>({ value, options, onChange, className = '' }: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div className={`flex rounded-lg border border-zinc-800 p-1 ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition ${value === o.value ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
