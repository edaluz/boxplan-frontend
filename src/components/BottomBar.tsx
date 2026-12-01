import { Link, useLocation } from 'react-router'
import { lastGroupId } from '../lib/lastGroup'
import { useMyGroups } from '../pages/GroupsPage'

/** Barra de pestañas fija abajo, solo en mobile (en desktop sigue el header). */
export default function BottomBar() {
  const { pathname } = useLocation()
  const groups = useMyGroups()
  const ids = groups.data?.map((g) => g.id) ?? []
  // Grupo actual: el de la URL; si no, el último abierto (si sigo en él); si tengo uno solo, ese.
  // En "Mis grupos" no hay grupo actual (salvo que tenga uno solo).
  const fromUrl = pathname.match(/^\/g\/([^/]+)/)?.[1]
  const remembered = pathname === '/' ? null : lastGroupId()
  const groupId = fromUrl
    ?? (remembered && ids.includes(remembered) ? remembered : undefined)
    ?? (ids.length === 1 ? ids[0] : undefined)

  const tabs = [
    { label: 'Inicio', to: groupId ? `/g/${groupId}` : '/', icon: HomeIcon, active: pathname === '/' || /^\/g\/[^/]+\/?$/.test(pathname) },
    { label: 'Timers', to: '/timers', icon: TimerIcon, active: pathname.startsWith('/timers') },
    { label: 'Miembros', to: groupId ? `/g/${groupId}/miembros` : '/miembros', icon: UsersIcon, active: /^\/(g\/[^/]+\/)?miembros/.test(pathname) },
    { label: 'Perfil', to: '/perfil', icon: UserIcon, active: pathname.startsWith('/perfil') },
  ]

  return (
    <nav className="fixed inset-x-0 bottom-0 z-[5] border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto flex max-w-md">
        {tabs.map(({ label, to, icon: Icon, active }) => {
          const cls = `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? 'text-lime-400' : 'text-zinc-400'}`
          return (
            <li key={label} className="flex-1">
              <Link to={to} className={cls} aria-current={active ? 'page' : undefined}><Icon />{label}</Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
)
const HomeIcon = () => <Svg><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></Svg>
const TimerIcon = () => <Svg><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5" /><path d="M9.5 2h5" /></Svg>
const UsersIcon = () => (
  <Svg><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18 13.8a5.6 5.6 0 0 1 3.5 5.2" /></Svg>
)
const UserIcon = () => <Svg><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Svg>
