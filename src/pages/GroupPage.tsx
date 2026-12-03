import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Avatar from '../components/Avatar'
import GroupEditDialog from '../components/GroupEditDialog'
import InviteButton from '../components/InviteButton'
import MembersPanel from '../components/MembersPanel'
import { useRememberGroup } from '../lib/lastGroup'
import Segmented from '../components/Segmented'
import { usePersistedChoice } from '../lib/usePersistedChoice'
import AthleteDay from './AthleteDay'
import CoachWeek from './CoachWeek'
import { RoleBadge, useMyGroups } from './GroupsPage'
import { endOfWeek, today } from '../lib/dates'

export default function GroupPage() {
  const { groupId = '' } = useParams()
  const groups = useMyGroups()
  const group = groups.data?.find((g) => g.id === groupId)
  const [showMembers, setShowMembers] = useState(false)
  const [editing, setEditing] = useState(false)
  // Fecha que se está mirando: la comparten Planificar y Entrenar (al cambiar de modo no vuelve a hoy)
  const [date, setDate] = useState(today)
  useRememberGroup(group?.id)
  // El coach puede planificar o entrenar (ver el día como un alumno: 1RM, timers, cargar score)
  const [coachView, setCoachView] = usePersistedChoice('boxplan.coachMode', ['plan', 'train'] as const, 'plan')

  if (groups.isLoading) return <p className="text-zinc-400">Cargando…</p>
  if (!group) return <p>Grupo no encontrado. <Link className="underline" to="/">Volver</Link></p>
  const planning = group.role === 'COACH' && coachView === 'plan'

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link to="/" className="inline-block text-sm text-zinc-400 hover:text-zinc-200">‹ Mis grupos</Link>
        <div className="flex flex-wrap items-center gap-3">
          {group.role === 'COACH' ? (
            // Coach: foto, nombre y ruedita son un solo botón que abre la configuración del grupo
            <button type="button" className="group flex min-w-0 items-center gap-3 text-left"
              onClick={() => setEditing(true)} aria-label="Configuración del grupo" title="Configuración del grupo">
              <Avatar url={group.avatarUrl} name={group.name} size={40} shape="rounded" />
              <h2 className="truncate text-xl font-bold group-hover:text-lime-300">{group.name}</h2>
              <GearIcon />
            </button>
          ) : (
            <span className="flex min-w-0 items-center gap-3">
              <Avatar url={group.avatarUrl} name={group.name} size={40} shape="rounded" />
              <h2 className="truncate text-xl font-bold">{group.name}</h2>
            </span>
          )}
          <RoleBadge role={group.role} />
          {group.role === 'COACH' && (
            <Segmented value={coachView} onChange={setCoachView}
              options={[{ value: 'plan', label: 'Planificar' }, { value: 'train', label: 'Entrenar' }]} />
          )}
          {planning && (
            <div className="ml-auto hidden flex-wrap items-center gap-2 md:flex">
              <button className={showMembers ? 'btn-primary' : 'btn-ghost'} onClick={() => setShowMembers(!showMembers)}>
                Miembros
              </button>
              <InviteButton groupId={groupId} groupName={group.name} />
            </div>
          )}
        </div>
      </div>
      {planning && showMembers && <div className="hidden md:block"><MembersPanel groupId={groupId} canManage /></div>}
      {planning
        ? <CoachWeek groupId={groupId} date={date} onDateChange={setDate} />
        : <AthleteDay groupId={groupId} date={date} onDateChange={setDate}
            hideAfter={group.role === 'ATHLETE' && !group.showNextWeek ? endOfWeek(today()) : undefined} />}
      {editing && <GroupEditDialog groupId={groupId} onClose={() => setEditing(false)} />}
    </div>
  )
}

/** Ruedita de configuración (trazo como los íconos de la bottom bar). */
function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden className="shrink-0 text-zinc-400 group-hover:text-lime-300">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}
