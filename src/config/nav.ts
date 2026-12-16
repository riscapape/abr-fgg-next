export type NavLeaf = { href: string; label: string }

export type NavGroup =
  | { kind: 'link'; href: string; label: string }
  | { kind: 'group'; label: string; items: NavLeaf[] }

export const navGroups: NavGroup[] = [
  { kind: 'link', href: '/dashboard', label: 'Dashboard' },
  {
    kind: 'group',
    label: 'Corrida',
    items: [
      { href: '/dados', label: 'Dados' },
      { href: '/desgaste', label: 'Desgaste' },
      { href: '/estrategias', label: 'Estratégias' },
      { href: '/qualys', label: 'Qualys' },
      { href: '/testes', label: 'Testes' }
    ]
  },
  {
    kind: 'group',
    label: 'Preparação',
    items: [
      { href: '/telemetrias', label: 'Telemetrias' },
      { href: '/planejamento', label: 'Planejamento' }
    ]
  },
  {
    kind: 'group',
    label: 'Mercados',
    items: [
      { href: '/mercado', label: 'Pilotos' },
      { href: '/mercado-dt', label: 'DTs' }
    ]
  },
  {
    kind: 'group',
    label: 'Outros',
    items: [
      { href: '/corrida', label: 'Dados Corrida' },
      { href: '/car', label: 'Carro' },
      { href: '/driver', label: 'Piloto' },
      { href: '/grupo', label: 'Grupo' },
      { href: '/sponsors', label: 'Sponsors' }
    ]
  }
]

/** A leaf is active when the pathname matches exactly or is a sub-route. */
export function isLeafActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/')
}

/** A group is active when any of its leaves is active. */
export function isGroupActive(pathname: string, items: NavLeaf[]) {
  return items.some(item => isLeafActive(pathname, item.href))
}