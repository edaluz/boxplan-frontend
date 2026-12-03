import { Link, Navigate, useParams } from 'react-router'
import Avatar from '../components/Avatar'
import InviteButton from '../components/InviteButton'
import MembersPanel from '../components/MembersPanel'
import { useRememberGroup } from '../lib/lastGroup'
import { RoleBadge, useMyGroups } from './GroupsPage'

/** Pestaña "Miembros" (bottom bar): quiénes están en el grupo; el coach además invita y gestiona roles. */
export default function MembersPage() {
  const { groupId = '' } = useParams()
  const groups = useMyGroups()
  const group = groups.data?.find((g) => g.id === groupId)
  useRememberGroup(group?.id)

  if (groups.isLoading) return <p className="text-zinc-400">Cargando…</p>
  if (!group) return <p>Grupo no encontrado. <Link className="underline" to="/">Volver</Link></p>
  const isCoach = group.role === 'COACH'

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {/* Pestaña raíz: sin flecha (para volver está Inicio). La tarjeta ya dice "Miembros". */}
      <div className="flex flex-wrap items-center gap-3">
        <Avatar url={group.avatarUrl} name={group.name} size={40} shape="rounded" />
        <h2 className="text-xl font-bold">{group.name}</h2>
        <RoleBadge role={group.role} />
      </div>
      {isCoach && <InviteButton groupId={groupId} groupName={group.name} />}
      <MembersPanel groupId={groupId} canManage={isCoach} />
    </div>
  )
}

/** "Miembros" sin grupo actual (desde "Mis grupos"): elegir de qué grupo. Con uno solo, va directo. */
export function MembersPicker() {
  const groups = useMyGroups()
  if (groups.isLoading) return <p className="text-zinc-400">Cargando…</p>
  if (groups.data?.length === 1) return <Navigate to={`/g/${groups.data[0].id}/miembros`} replace />

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h2 className="text-xl font-bold">Miembros</h2>
      {groups.data?.length === 0 ? (
        <p className="text-zinc-400">Todavía no estás en ningún grupo.</p>
      ) : (
        <>
          <p className="text-sm text-zinc-400">¿De qué grupo querés ver los miembros?</p>
          <ul className="space-y-2">
            {groups.data?.map((g) => (
              <li key={g.id}>
                <Link to={`/g/${g.id}/miembros`} className="card flex items-center justify-between gap-3 hover:border-zinc-600">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar url={g.avatarUrl} name={g.name} size={40} shape="rounded" />
                    <span className="truncate font-semibold">{g.name}</span>
                  </span>
                  <span className="flex items-center gap-2"><RoleBadge role={g.role} /><span aria-hidden className="text-zinc-500">›</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
