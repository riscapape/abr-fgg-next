'use client'

import { useSyncExternalStore } from 'react'
import { useTheme } from '@/components/providers/theme-provider'
import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const THEME_OPTIONS = [
  { value: 'light', label: 'Claro', Icon: SunIcon },
  { value: 'dark', label: 'Escuro', Icon: MoonIcon },
  { value: 'system', label: 'Sistema', Icon: MonitorIcon }
] as const

/**
 * Seletor de tema (Claro / Escuro / Sistema) via next-themes.
 * O CSS já define as variáveis em `:root` e `.dark`; o ThemeProvider
 * (layout raiz) aplica a classe `dark` no <html>.
 */
export function ThemeMenu() {
  const { theme, resolvedTheme, setTheme } = useTheme()

  // "Já montou?" sem setState em effect (regra react-hooks/set-state-in-effect):
  // no servidor/hidratação retorna false, no client retorna true.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  // Ícone do gatilho: evita mismatch de hidratação (antes do mount só
  // sabemos o defaultTheme).
  const isDark =
    mounted && (theme === 'dark' || (theme === 'system' && resolvedTheme === 'dark'))
  const TriggerIcon = !mounted ? MonitorIcon : isDark ? MoonIcon : SunIcon

  const currentLabel =
    THEME_OPTIONS.find(option => option.value === (theme ?? 'system'))?.label ??
    'Sistema'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Tema: ${currentLabel}`}
        title={`Tema: ${currentLabel}`}
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-9')}
      >
        <TriggerIcon className="size-4" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Tema</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme ?? 'system'}
            onValueChange={value => setTheme(value)}
          >
            {THEME_OPTIONS.map(({ value, label, Icon }) => (
              <DropdownMenuRadioItem key={value} value={value}>
                <Icon className="size-4" aria-hidden />
                <span>{label}</span>
                {(theme ?? 'system') === value && (
                  <span
                    aria-hidden
                    className="ml-auto text-xs text-muted-foreground"
                  >
                    ✓
                  </span>
                )}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <div className="px-1.5 py-1 text-xs text-muted-foreground">
          {mounted && theme === 'system'
            ? `Sistema: ${resolvedTheme === 'dark' ? 'escuro' : 'claro'}`
            : 'Escolha o tema do app'}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}