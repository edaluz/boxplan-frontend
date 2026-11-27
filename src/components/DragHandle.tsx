import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'

/** Manija ⠿ para arrastrar. touch-none: en el celular el arrastre arranca desde acá y el resto scrollea normal. */
export default function DragHandle({ attributes, listeners, setRef, label = 'Arrastrar para mover' }: {
  attributes: DraggableAttributes
  listeners: DraggableSyntheticListeners
  setRef: (el: HTMLElement | null) => void
  label?: string
}) {
  return (
    <button type="button" ref={setRef} {...attributes} {...listeners} aria-label={label} title={label}
      className="-m-1 shrink-0 cursor-grab touch-none rounded-md px-2 py-1 text-lg leading-none text-zinc-500 hover:bg-zinc-700/60 hover:text-zinc-200 active:cursor-grabbing">
      ⠿
    </button>
  )
}
