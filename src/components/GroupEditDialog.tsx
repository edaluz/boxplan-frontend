import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { useMyGroups } from '../pages/GroupsPage'
import Avatar from './Avatar'
import { Modal } from './CopyDialogs'
import ErrorText from './ErrorText'
import ImageCropDialog from './ImageCropDialog'

type MyGroup = components['schemas']['MyGroupDto']

/** Coach: foto y nombre del grupo. La foto se guarda al elegirla; el nombre con "Guardar". */
export default function GroupEditDialog({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const group = useMyGroups().data?.find((g) => g.id === groupId)
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(group?.name ?? '')
  const [cropping, setCropping] = useState<File | null>(null)

  const onSaved = (g: MyGroup) =>
    qc.setQueryData<MyGroup[]>(['me', 'groups'], (old) => old?.map((x) => (x.id === g.id ? g : x)))
  const path = { params: { path: { id: groupId } } }
  const rename = useMutation({
    mutationFn: () => unwrap(api.PATCH('/groups/{id}', { ...path, body: { name: name.trim() } })),
    onSuccess: (g) => { onSaved(g); onClose() },
  })
  const upload = useMutation({
    mutationFn: (image: string) => unwrap(api.PUT('/groups/{id}/avatar', { ...path, body: { image } })),
    onSuccess: onSaved,
  })
  const visibility = useMutation({
    mutationFn: (showNextWeek: boolean) => unwrap(api.PATCH('/groups/{id}', { ...path, body: { showNextWeek } })),
    onSuccess: onSaved,
  })
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE('/groups/{id}/avatar', path)),
    onSuccess: onSaved,
  })

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) setCropping(file)
  }

  if (!group) return null
  return (
    <Modal title="Configuración del grupo" onClose={onClose}>
      <div className="flex flex-col items-center gap-3">
        <Avatar url={group.avatarUrl} name={group.name} size={96} shape="rounded" />
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
            {upload.isPending ? 'Subiendo…' : group.avatarUrl ? 'Cambiar foto' : 'Subir foto'}
          </button>
          {group.avatarUrl && (
            <button type="button" className="btn-ghost" onClick={() => remove.mutate()} disabled={remove.isPending}>Quitar foto</button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); rename.mutate() }}>
        <div>
          <label>Nombre del grupo</label>
          <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </div>
        <ErrorText error={upload.error ?? remove.error ?? rename.error} />
        <button className="btn-primary w-full" disabled={!name.trim() || name.trim() === group.name || rename.isPending}>
          Guardar
        </button>
      </form>
      <label className="mb-0 flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-800 p-3 text-sm text-zinc-200">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-lime-400"
          checked={group.showNextWeek} disabled={visibility.isPending}
          onChange={(e) => visibility.mutate(e.target.checked)} />
        <span>
          <span className="font-semibold">Los alumnos ven la semana siguiente</span>
          <span className="mt-0.5 block text-xs font-normal text-zinc-400">
            Si lo desactivás, ven la planificación solo hasta el domingo de esta semana; la siguiente se publica sola el lunes. Vos seguís viendo todo.
          </span>
        </span>
      </label>
      <ErrorText error={visibility.error} />
      {cropping && (
        <ImageCropDialog file={cropping} shape="rounded" onCancel={() => setCropping(null)}
          onConfirm={(image) => { setCropping(null); upload.mutate(image) }} />
      )}
    </Modal>
  )
}
