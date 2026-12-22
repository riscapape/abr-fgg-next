import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  CalendarDays,
  Car,
  CarFront,
  FlaskConical,
  Flag,
  Gauge,
  LayoutDashboard,
  ClipboardList,
  Handshake,
  LayoutGrid,
  Target,
  Timer,
  TrendingUp,
  User,
  UserCog,
  UsersRound,
  Database,
  UserRoundCheck,
  PiggyBank
} from 'lucide-react'

export type NavLeaf = {
  href: string
  label: string
  icon: LucideIcon
}

export type NavGroup =
  | { kind: 'link'; href: string; label: string; icon: LucideIcon }
  | { kind: 'group'; label: string; icon: LucideIcon; items: NavLeaf[] }

/** Accent por grupo — usado para `bg-...`/`text-...` dinâmicos no nav. */
export const NAV_ACCENTS = {
  dashboard: { chip: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', text: 'text-amber-600 dark:text-amber-400' },
  corrida: { chip: 'bg-rose-500/15 text-rose-600 dark:text-rose-400', text: 'text-rose-600 dark:text-rose-400' },
  preparacao: { chip: 'bg-sky-500/15 text-sky-600 dark:text-sky-400', text: 'text-sky-600 dark:text-sky-400' },
  mercados: { chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', text: 'text-emerald-600 dark:text-emerald-400' },
  outros: { chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-400', text: 'text-violet-600 dark:text-violet-400' }
} as const

type NavAccentKey = keyof typeof NAV_ACCENTS

export type NavGroupType = NavGroup & { accentKey: NavAccentKey }

export const navGroups: NavGroupType[] = [
  { kind: 'link', href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, accentKey: 'dashboard' },
  {
    kind: 'group',
    label: 'Corrida',
    icon: Flag,
    accentKey: 'corrida',
    items: [
      { href: '/dados', label: 'Dados', icon: Database },
      { href: '/desgaste', label: 'Desgaste', icon: Gauge },
      { href: '/estrategias', label: 'Estratégias', icon: Target },
      { href: '/qualys', label: 'Qualys', icon: Timer },
      { href: '/testes', label: 'Testes', icon: FlaskConical }
    ]
  },
  {
    kind: 'group',
    label: 'Preparação',
    icon: ClipboardList,
    accentKey: 'preparacao',
    items: [
      { href: '/telemetrias', label: 'Telemetrias', icon: Activity },
      { href: '/planejamento', label: 'Planejamento', icon: CalendarDays }
    ]
  },
  {
    kind: 'group',
    label: 'Mercados',
    icon: TrendingUp,
    accentKey: 'mercados',
    items: [
      { href: '/mercado', label: 'Pilotos', icon: UserRoundCheck },
      { href: '/mercado-dt', label: 'DTs', icon: UserCog }
    ]
  },
  {
    kind: 'group',
    label: 'Outros',
    icon: LayoutGrid,
    accentKey: 'outros',
    items: [
      { href: '/corrida', label: 'Dados Corrida', icon: CarFront },
      { href: '/car', label: 'Carro', icon: Car },
      { href: '/driver', label: 'Piloto', icon: User },
      { href: '/grupo', label: 'Grupo', icon: UsersRound },
      { href: '/sponsors', label: 'Sponsors', icon: Handshake },
      { href: '/economia', label: 'Economia', icon: PiggyBank }
    ]
  }
]

export function accentFor(group: NavGroupType) {
  return NAV_ACCENTS[group.accentKey]
}

/** A leaf is active when the pathname matches exactly or is a sub-route. */
export function isLeafActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/')
}

/** A group is active when any of its leaves is active. */
export function isGroupActive(pathname: string, items: NavLeaf[]) {
  return items.some(item => isLeafActive(pathname, item.href))
}
