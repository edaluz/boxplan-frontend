import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Fragment, useEffect, useRef, useState } from 'react'
import DragHandle from './DragHandle'
import { useFieldArray, useForm, useWatch, type Control, type UseFormRegister } from 'react-hook-form'
import TemplatePicker, { templatesKey } from './TemplatePicker'
import { z } from 'zod'
import { api, unwrap, type Workout } from '../api/client'
import type { components } from '../api/schema'
import { formatDay } from '../lib/dates'
import { youtubeId } from '../lib/youtube'
import { SCORE_LABEL } from '../lib/scores'
import { workoutsKey } from '../lib/useWorkouts'
import { BLOCK_TYPE_LABEL, EMOM_EVERY, MINUTES } from '../lib/blockTypes'
import { fmtDuration } from '../timers/plan'
import ErrorText from './ErrorText'
import YouTubeEmbed from './YouTubeEmbed'

const BLOCK_TYPES = ['FREE', 'STRENGTH', 'AMRAP', 'FOR_TIME', 'EMOM', 'VIDEO'] as const
const TIMED = ['AMRAP', 'FOR_TIME', 'EMOM'] as const
const isTimed = (t: string) => (TIMED as readonly string[]).includes(t)
const SCORE_TYPES = ['TIME', 'REPS', 'ROUNDS_REPS', 'LOAD', 'TEXT'] as const

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string(),
  isEvent: z.boolean(),
  eventName: z.string(),
  blocks: z.array(z.object({
    id: z.string().optional(),
    type: z.enum(BLOCK_TYPES),
    title: z.string().optional(),
    content: z.string(),
    movement: z.string(),
    videoUrl: z.string(),
    durationMin: z.string(),
    intervalSec: z.string(),
    sets: z.array(z.object({ sets: z.string(), reps: z.string(), percent: z.string() })),
    scoreType: z.enum(SCORE_TYPES).or(z.literal('')),
  }).superRefine((b, ctx) => {
    const err = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (b.type === 'VIDEO') {
      if (!youtubeId(b.videoUrl)) err('videoUrl', 'Pegá un link de YouTube')
      return
    }
    if (!b.content.trim() && !b.sets.some((s) => s.reps.trim())) err('content', 'Escribí el contenido o cargá series')
    if (isTimed(b.type) && !b.durationMin) err('durationMin', 'Elegí el tiempo')
    if (b.type === 'EMOM' && !b.intervalSec) err('intervalSec', 'Elegí cada cuánto')
  })),
}).superRefine((f, ctx) => {
  if (f.isEvent && !f.eventName.trim()) ctx.addIssue({ code: 'custom', path: ['eventName'], message: 'Poné el nombre del evento' })
  if (!f.isEvent && !f.blocks.length) ctx.addIssue({ code: 'custom', path: ['eventName'], message: 'Agregá al menos un bloque' })
})
type Form = z.infer<typeof schema>

const emptyBlock = (n: number): Form['blocks'][number] => ({
  type: 'FREE', title: `Bloque ${n}`, content: '', movement: '', videoUrl: '', durationMin: '', intervalSec: '', sets: [], scoreType: '',
})
const emptySet = () => ({ sets: '1', reps: '', percent: '' })
const row = (sets: number, reps: string, percent: number) => ({ sets: String(sets), reps, percent: String(percent) })
/** Rutas típicas para arrancar rápido; después se editan. */
const STRENGTH_PRESETS: { label: string; rows: () => ReturnType<typeof row>[] }[] = [
  { label: 'Escalera 50→80%', rows: () => [row(1, '3', 50), row(1, '3', 60), row(2, '2', 70), row(2, '1', 80)] },
  { label: '5×5 al 75%', rows: () => [row(5, '5', 75)] },
  { label: '5-3-1', rows: () => [row(1, '5', 65), row(1, '3', 75), row(1, '1', 85)] },
  { label: 'Hasta 1RM', rows: () => [row(1, '3', 70), row(1, '2', 80), row(1, '1', 90), row(3, '1', 95)] },
]

type FormBlock = Form['blocks'][number]
type BlockInput = components['schemas']['BlockInputDto']
/** Bloque guardado (o de plantilla) → campos del formulario. */
type BlockLike = {
  id?: string; type: FormBlock['type']; title?: string | null; content?: string | null; movement?: string | null
  videoUrl?: string | null; durationSec?: number | null; intervalSec?: number | null
  sets?: { sets: number; reps: string; percent?: number | null }[] | null; scoreType?: FormBlock['scoreType'] | null
}

function toFormBlock(b: BlockLike): FormBlock {
  return {
    id: b.id, type: b.type, title: b.title ?? '', content: b.content ?? '', movement: b.movement ?? '', videoUrl: b.videoUrl ?? '',
    durationMin: b.durationSec ? String(Math.round(b.durationSec / 60)) : '',
    intervalSec: b.intervalSec ? String(b.intervalSec) : '',
    sets: (b.sets ?? []).map((s) => ({ sets: String(s.sets), reps: s.reps, percent: s.percent?.toString() ?? '' })),
    scoreType: b.scoreType ?? '',
  }
}

/** Campos del formulario → body de la API. */
function toBlockInput(b: FormBlock): BlockInput {
  return {
    ...(b.id ? { id: b.id } : {}),
    type: b.type,
    title: b.title || undefined,
    content: b.content,
    movement: b.type === 'STRENGTH' ? b.movement || undefined : undefined,
    sets: b.type === 'STRENGTH'
      ? b.sets.filter((s) => s.reps.trim()).map((s) => ({
          sets: Number(s.sets) || 1,
          reps: s.reps.trim(),
          percent: s.percent ? Number(s.percent.replace(',', '.')) : undefined,
        }))
      : undefined,
    videoUrl: b.videoUrl.trim() || undefined,
    durationSec: isTimed(b.type) && b.durationMin ? Number(b.durationMin) * 60 : undefined,
    intervalSec: b.type === 'EMOM' && b.intervalSec ? Number(b.intervalSec) : undefined,
    scoreType: b.type === 'VIDEO' ? undefined : b.scoreType || undefined,
  }
}

const MOVEMENTS = [
  'Snatch', 'Power snatch', 'Hang snatch', 'Snatch pull', 'Overhead squat',
  'Clean', 'Power clean', 'Hang clean', 'Clean & Jerk', 'Jerk', 'Push jerk', 'Split jerk', 'Clean pull',
  'Back squat', 'Front squat', 'Deadlift', 'Bench press', 'Strict press', 'Push press',
]

export default function WorkoutEditor({ groupId, date, workout, onClose }: {
  groupId: string
  date: string
  workout?: Workout
  onClose: () => void
}) {
  const qc = useQueryClient()
  const { register, control, handleSubmit, formState, getValues, setValue } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: workout
      ? {
          date: workout.date,
          title: workout.title ?? '',
          isEvent: !!workout.eventName,
          eventName: workout.eventName ?? '',
          blocks: workout.blocks.map(toFormBlock),
        }
      : { date, title: '', isEvent: false, eventName: '', blocks: [emptyBlock(1)] },
  })
  const blocks = useFieldArray({ control, name: 'blocks' })
  const watched = useWatch({ control, name: 'blocks' })
  const isEvent = useWatch({ control, name: 'isEvent' })
  const [showTemplates, setShowTemplates] = useState(false)
  const [tplMsg, setTplMsg] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  /** Reordena; los títulos "Bloque N" sin renombrar se renumeran solos. */
  const onBlockDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = blocks.fields.findIndex((f) => f.id === active.id)
    const to = blocks.fields.findIndex((f) => f.id === over.id)
    if (from < 0 || to < 0) return
    blocks.move(from, to)
    renumberTitles()
  }
  const renumberTitles = () => {
    getValues('blocks').forEach((b, j) => {
      if (/^Bloque \d+$/.test(b.title) && b.title !== `Bloque ${j + 1}`) setValue(`blocks.${j}.title`, `Bloque ${j + 1}`)
    })
  }

  const saveTemplate = useMutation({
    mutationFn: (v: { name: string; blocks: FormBlock[] }) =>
      unwrap(api.POST('/me/templates', {
        body: { name: v.name, blocks: v.blocks.map((b) => ({ ...toBlockInput(b), id: undefined })) },
      })),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: templatesKey })
      setTplMsg(`Plantilla "${t.name}" guardada`)
    },
  })
  const askAndSave = (defaultName: string, list: FormBlock[]) => {
    const name = window.prompt('Nombre de la plantilla', defaultName)?.trim()
    if (name) { setTplMsg(null); saveTemplate.mutate({ name, blocks: list }) }
  }
  const isUntouched = (b: FormBlock) => !b.id && !b.content.trim() && !b.sets.length && !b.videoUrl.trim()
  /** Evento: el bloque vacío por defecto sobra; sin evento, un día necesita al menos uno. */
  const toggleEvent = (on: boolean) => {
    setValue('isEvent', on)
    const current = getValues('blocks')
    if (on && current.length === 1 && isUntouched(current[0])) blocks.remove(0)
    if (!on && current.length === 0) blocks.append(emptyBlock(1))
  }
  const applyTemplate = (list: BlockInput[]) => {
    // Si el único bloque es el vacío por defecto, la plantilla lo reemplaza
    const current = getValues('blocks')
    const onlyEmpty = current.length === 1 && !current[0].id && !current[0].content.trim()
      && !current[0].sets.length && !current[0].videoUrl.trim()
    const start = onlyEmpty ? 0 : current.length
    const next = list.map((b, j) => ({ ...toFormBlock(b), id: undefined, title: b.title || `Bloque ${start + j + 1}` }))
    if (onlyEmpty) blocks.replace(next)
    else blocks.append(next)
    setShowTemplates(false)
  }

  const save = useMutation({
    mutationFn: (f: Form) => {
      const body = {
        date: f.date,
        title: f.title.trim() || undefined,
        eventName: f.isEvent ? f.eventName.trim() : '',
        blocks: f.blocks.map(toBlockInput),
      }
      return workout
        ? unwrap(api.PUT('/workouts/{id}', { params: { path: { id: workout.id } }, body }))
        : unwrap(api.POST('/groups/{id}/workouts', { params: { path: { id: groupId } }, body }))
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: workoutsKey(groupId) }); onClose() },
  })

  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE('/workouts/{id}', { params: { path: { id: workout!.id } } })),
    onSuccess: () => { qc.invalidateQueries({ queryKey: workoutsKey(groupId) }); onClose() },
  })

  return (
    <div className="fixed inset-0 z-10 flex justify-center overflow-y-auto bg-black/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={onClose}>
      <form className="card my-8 h-fit w-full max-w-2xl space-y-4 bg-zinc-900" onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit((f) => save.mutate(f))}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold capitalize">{workout ? 'Editar' : 'Nuevo'} · {formatDay(date)}</h3>
          <button type="button" className="text-zinc-400 hover:text-zinc-100" onClick={onClose}>✕</button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label>Título (opcional)</label>
            <input {...register('title')} placeholder="Murph, Semana de test…" />
            <ErrorText error={formState.errors.title?.message} />
          </div>
          <div><label>Fecha</label><input type="date" {...register('date')} /></div>
        </div>

        <div className={`space-y-2 rounded-xl border p-3 ${isEvent ? 'border-amber-400/70 bg-amber-400/10' : 'border-zinc-800'}`}>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-zinc-200">
            <input type="checkbox" className="size-4 shrink-0 p-0 accent-amber-400" checked={isEvent} onChange={(e) => toggleEvent(e.target.checked)} />
            🏆 Día de evento / competencia
          </label>
          {isEvent && (
            <input {...register('eventName')} placeholder="Open 26.1, Torneo de verano…" maxLength={100} />
          )}
          {isEvent && <p className="text-xs text-zinc-400">Se destaca en dorado en el calendario. Los bloques son opcionales.</p>}
          <ErrorText error={formState.errors.eventName?.message} />
        </div>

        <div className="space-y-3">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onBlockDragEnd}>
          <SortableContext items={blocks.fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          {blocks.fields.map((field, i) => {
            const type = watched?.[i]?.type ?? field.type
            const errs = formState.errors.blocks?.[i]
            return (
            <SortableCard key={field.id} id={field.id}>
            {(handle) => (<>
              <div className="flex items-center gap-2">
                {handle}
                <span className="text-sm font-semibold text-zinc-300">{watched?.[i]?.title || `Bloque ${i + 1}`}</span>
                <span className="text-xs uppercase tracking-wide text-zinc-500">{BLOCK_TYPE_LABEL[type]}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="col-span-2 sm:col-span-2">
                  <label>Título</label>
                  <input {...register(`blocks.${i}.title`)} placeholder={`Bloque ${i + 1}`} />
                </div>
                <div className={type === 'VIDEO' ? 'col-span-2' : ''}>
                  <label>Tipo</label>
                  <select {...register(`blocks.${i}.type`)}>
                    {BLOCK_TYPES.map((t) => <option key={t} value={t}>{BLOCK_TYPE_LABEL[t]}</option>)}
                  </select>
                </div>
                {type !== 'VIDEO' && (
                  <div>
                    <label>Score</label>
                    <select {...register(`blocks.${i}.scoreType`)}>
                      <option value="">Sin score</option>
                      {SCORE_TYPES.map((t) => <option key={t} value={t}>{SCORE_LABEL[t]}</option>)}
                    </select>
                  </div>
                )}
              </div>

              {isTimed(type) && (
                <div className="grid grid-cols-2 gap-2">
                  {type === 'EMOM' && (
                    <div>
                      <label>Cada</label>
                      <select {...register(`blocks.${i}.intervalSec`)}>
                        <option value="">Elegir…</option>
                        {EMOM_EVERY.map((s) => <option key={s} value={s}>{s < 60 ? `${s} seg` : `${fmtDuration(s)} min`}</option>)}
                      </select>
                      <ErrorText error={errs?.intervalSec?.message} />
                    </div>
                  )}
                  <div>
                    <label>{type === 'AMRAP' ? 'Duración' : type === 'FOR_TIME' ? 'Time cap' : 'Durante'}</label>
                    <select {...register(`blocks.${i}.durationMin`)}>
                      <option value="">Elegir…</option>
                      {MINUTES.map((m) => <option key={m} value={m}>{m} min</option>)}
                    </select>
                    <ErrorText error={errs?.durationMin?.message} />
                  </div>
                </div>
              )}

              {type === 'VIDEO' ? (
                <div className="space-y-2">
                  <div>
                    <label>Link de YouTube</label>
                    <input inputMode="url" placeholder="https://youtu.be/…" {...register(`blocks.${i}.videoUrl`)} />
                    <ErrorText error={errs?.videoUrl?.message} />
                    <VideoPreview control={control} index={i} />
                  </div>
                  <textarea rows={2} {...register(`blocks.${i}.content`)} placeholder="Descripción (opcional)" />
                </div>
              ) : (
                <>
                  <StrengthFields control={control} register={register} index={i} />
                  <textarea rows={type === 'STRENGTH' ? 2 : 3} {...register(`blocks.${i}.content`)}
                    placeholder={type === 'STRENGTH' ? 'Notas (opcional): descanso 2 min, pausa abajo…' : '21-15-9\nThrusters 43/30kg\nPull-ups'} />
                  <ErrorText error={errs?.content?.message} />
                </>
              )}
              <div className="flex gap-2 text-xs">
                <button type="button" className="btn-ghost px-2 py-1" disabled={i === 0} onClick={() => { blocks.move(i, i - 1); renumberTitles() }}>↑</button>
                <button type="button" className="btn-ghost px-2 py-1" disabled={i === blocks.fields.length - 1} onClick={() => { blocks.move(i, i + 1); renumberTitles() }}>↓</button>
                <button type="button" className="btn-ghost ml-auto px-2 py-1" title="Guardar este bloque como plantilla"
                  onClick={() => askAndSave(getValues(`blocks.${i}.title`) || `Bloque ${i + 1}`, [getValues(`blocks.${i}`)])}>
                  ☆ Plantilla
                </button>
                <button type="button" className="btn-danger px-2 py-1" onClick={() => { blocks.remove(i); renumberTitles() }}>Quitar</button>
              </div>
            </>)}
            </SortableCard>
            )
          })}
          </SortableContext>
          </DndContext>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost" onClick={() => blocks.append(emptyBlock(blocks.fields.length + 1))}>+ Agregar bloque</button>
            <button type="button" className="btn-ghost" onClick={() => blocks.append({ ...emptyBlock(blocks.fields.length + 1), type: 'VIDEO' })}>▶ Agregar video</button>
            <button type="button" className={showTemplates ? 'btn-primary' : 'btn-ghost'} onClick={() => setShowTemplates(!showTemplates)}>
              + Desde plantilla
            </button>
            <button type="button" className="btn-ghost" disabled={!blocks.fields.length || saveTemplate.isPending}
              onClick={() => askAndSave(getValues('title') || 'Día', getValues('blocks'))}>
              ☆ Guardar día como plantilla
            </button>
          </div>
          {showTemplates && <TemplatePicker onUse={applyTemplate} />}
          {tplMsg && <p className="text-sm text-lime-300">{tplMsg}</p>}
          <ErrorText error={saveTemplate.error} />
        </div>

        <ErrorText error={save.error ?? remove.error} />
        <div className="flex gap-2">
          {workout && (
            <button type="button" className="btn-danger" disabled={remove.isPending}
              onClick={() => confirm('¿Borrar este workout y sus scores?') && remove.mutate()}>
              Borrar
            </button>
          )}
          <button className="btn-primary ml-auto" disabled={save.isPending}>Guardar</button>
        </div>
      </form>
    </div>
  )
}

/** Movimiento + ruta de series; solo en bloques de Fuerza. */
function StrengthFields({ control, register, index }: {
  control: Control<Form>
  register: UseFormRegister<Form>
  index: number
}) {
  const type = useWatch({ control, name: `blocks.${index}.type` })
  const rows = useFieldArray({ control, name: `blocks.${index}.sets` })
  const current = useWatch({ control, name: `blocks.${index}.sets` })
  // Al pasar un bloque a Fuerza (no al abrir uno guardado) arranca con la escalera
  const prevType = useRef(type)
  useEffect(() => {
    if (type === 'STRENGTH' && prevType.current !== 'STRENGTH' && !current?.length) rows.replace(STRENGTH_PRESETS[0].rows())
    prevType.current = type
  }, [type]) // eslint-disable-line react-hooks/exhaustive-deps
  if (type !== 'STRENGTH') return null

  /** Nueva fila = copia de la anterior con +10% (50 → 60). */
  const addRow = () => {
    const last = current?.at(-1)
    if (!last) return rows.append(emptySet())
    const pct = Number(last.percent.replace(',', '.'))
    rows.append({ ...last, percent: last.percent && Number.isFinite(pct) ? String(Math.min(pct + 10, 150)) : last.percent })
  }

  /** Fila nueva entre j y j+1 = copia de la de arriba con el % a mitad de camino (80 y 90 → 85). */
  const insertAfter = (j: number) => {
    const prev = current?.[j]
    const next = current?.[j + 1]
    if (!prev) return
    const a = Number(prev.percent.replace(',', '.'))
    const b = Number(next?.percent.replace(',', '.'))
    const percent = prev.percent.trim() && next?.percent.trim() && Number.isFinite(a) && Number.isFinite(b)
      ? String(Math.round(a + b) / 2)
      : prev.percent
    rows.insert(j + 1, { ...prev, percent }, { focusName: `blocks.${index}.sets.${j + 1}.percent` })
  }

  return (
    <div className="space-y-2 rounded-md bg-zinc-950/60 p-2">
      <div>
        <label>Movimiento</label>
        <input list="movements" placeholder="Snatch, Clean & Jerk…" {...register(`blocks.${index}.movement`)} />
        <datalist id="movements">{MOVEMENTS.map((m) => <option key={m} value={m} />)}</datalist>
      </div>
      {rows.fields.length > 0 && (
        <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 text-xs text-zinc-400">
          <span>Series</span><span>Reps</span><span>% 1RM</span><span />
        </div>
      )}
      {rows.fields.length > 0 && (
        <div>
          {rows.fields.map((f, j) => (
            <Fragment key={f.id}>
              <div className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2">
                <input inputMode="numeric" {...register(`blocks.${index}.sets.${j}.sets`)} />
                <input placeholder="2 o 1+1" {...register(`blocks.${index}.sets.${j}.reps`)} />
                <input inputMode="decimal" placeholder="60" {...register(`blocks.${index}.sets.${j}.percent`)} />
                <button type="button" className="px-2 text-zinc-500 hover:text-red-300" onClick={() => rows.remove(j)}>✕</button>
              </div>
              {/* Insertar entre filas; siempre visible (en el celu no hay hover) */}
              {j < rows.fields.length - 1 && (
                <button type="button" onClick={() => insertAfter(j)} aria-label="Insertar serie acá" title="Insertar serie acá"
                  className="group flex h-5 w-full items-center gap-2 text-zinc-600 outline-none hover:text-lime-300 focus-visible:text-lime-300">
                  <span className="h-px flex-1 bg-zinc-800 group-hover:bg-lime-400/40 group-focus-visible:bg-lime-400/40" />
                  <span className="text-sm leading-none">+</span>
                  <span className="h-px flex-1 bg-zinc-800 group-hover:bg-lime-400/40 group-focus-visible:bg-lime-400/40" />
                </button>
              )}
            </Fragment>
          ))}
        </div>
      )}
      <button type="button" className="btn-ghost w-full px-2 py-1 text-xs" onClick={addRow}>+ Serie</button>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-zinc-500">Atajos:</span>
        {STRENGTH_PRESETS.map((p) => (
          <button key={p.label} type="button" className="rounded-full border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:border-lime-400 hover:text-lime-300"
            onClick={() => rows.replace(p.rows())}>{p.label}</button>
        ))}
      </div>
    </div>
  )
}

/** Vista previa del video mientras se edita el bloque. */
function VideoPreview({ control, index }: { control: Control<Form>; index: number }) {
  const url = useWatch({ control, name: `blocks.${index}.videoUrl` })
  return url && youtubeId(url) ? <YouTubeEmbed url={url} compact /> : null
}

/** Tarjeta de bloque arrastrable; pasa la manija al contenido. */
function SortableCard({ id, children }: { id: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`space-y-2 rounded-xl border border-zinc-700 border-l-4 border-l-lime-400/70 bg-zinc-800/40 p-3 ${isDragging ? 'relative z-10 opacity-80 shadow-2xl' : ''}`}>
      {children(<DragHandle attributes={attributes} listeners={listeners} setRef={setActivatorNodeRef} label="Arrastrar para reordenar" />)}
    </div>
  )
}
