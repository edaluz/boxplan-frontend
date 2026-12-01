import { useState } from 'react'
import { Link, useParams } from 'react-router'
import InviteButton from '../components/InviteButton'
import MembersPanel from '../components/MembersPanel'
import { useRememberGroup } from '../lib/lastGroup'
import Segmented from '../components/Segmented'
import { usePersistedChoice } from '../lib/usePersistedChoice'
import AthleteDay from './AthleteDay'
import CoachWeek from './CoachWeek'
import { RoleBadge, useMyGroups } from './GroupsPage'

export default function GroupPage() {
  const { groupId = '' } = useParams()
  const groups = useMyGroups()
  const group = groups.data?.find((g) => g.id === groupId)
  const [showMembers, setShowMembers] = useState(false)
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
          <h2 className="text-xl font-bold">{group.name}</h2>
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
      {planning ? <CoachWeek groupId={groupId} /> : <AthleteDay groupId={groupId} />}
    </div>
  )
}
