'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'

type Theme = 'light' | 'dark' | 'system'

const ThemeContext = createContext<{
  theme: Theme
  setTheme: (nextTheme: Theme) => void
  resolvedTheme: 'light' | 'dark'
} | null>(null)

/**
 * ThemeProvider customizado que NÃO injeta nenhuma tag <script>.
 *
 * Gerencia o tema (claro/escuro/sistema) via localStorage + useEffect,
 * aplicando/removendo a classe `dark` no elemento <html>.
 *
 * Isso evita o erro do Next.js 16:
 * "Encountered a script tag while rendering React component",
 * que ocorre quando o next-themes injeta scripts durante a
 * hidratação de um Server Component.
 */
export function ThemeProvider({
  children,
  attribute = 'class',
  defaultTheme = 'system',
  enableSystem = true,
  disableTransitionOnChange = true
}: {
  children: React.ReactNode
  attribute?: string
  defaultTheme?: Theme
  enableSystem?: boolean
  disableTransitionOnChange?: boolean
}) {
  const [mounted, setMounted] = useState(false)
  const [theme, setThemeState] = useState<Theme>(defaultTheme)

  // Lê o tema salvo no localStorage após o mount (evita mismatch de hidratação).
  useEffect(() => {
    setMounted(true)

    if (typeof window === 'undefined') return

    const stored = window.localStorage.getItem('next-theme') as Theme | null
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      setThemeState(stored)
    }
  }, [])

  // Resolve o tema efetivo considerando 'system' e prefers-color-scheme.
  const resolvedTheme = useCallback((): 'light' | 'dark' => {
    if (theme === 'system' && enableSystem && typeof window !== 'undefined') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
    }
    return theme === 'dark' ? 'dark' : 'light'
  }, [theme, enableSystem])

  // Aplica a classe no <html> sempre que o tema mudar.
  useEffect(() => {
    if (!mounted || typeof window === 'undefined' || typeof document === 'undefined') {
      return
    }

    const html = document.documentElement
    const current = resolvedTheme()

    if (attribute === 'class') {
      if (current === 'dark') {
        html.classList.add('dark')
      } else {
        html.classList.remove('dark')
      }
    }

    // Sincroniza entre abas via storage event.
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'next-theme') {
        const value = event.newValue as Theme | null
        if (value === 'light' || value === 'dark' || value === 'system') {
          setThemeState(value)
        }
      }
    }

    window.addEventListener('storage', handleStorage)

    // Observa mudanças no prefers-color-scheme quando usando 'system'.
    let mediaQuery: MediaQueryList | null = null
    if (theme === 'system' && enableSystem) {
      mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const handleChange = () => {
        // Força re-aplicação da classe quando o tema do sistema muda.
        const current = resolvedTheme()
        if (attribute === 'class') {
          if (current === 'dark') {
            html.classList.add('dark')
          } else {
            html.classList.remove('dark')
          }
        }
      }
      mediaQuery.addEventListener('change', handleChange)
      return () => {
        mediaQuery?.removeEventListener('change', handleChange)
        window.removeEventListener('storage', handleStorage)
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage)
    }
  }, [mounted, theme, attribute, enableSystem, resolvedTheme])

  // Salva no localStorage quando o tema muda.
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('next-theme', theme)
    }
  }, [theme])

  const value = {
    theme,
    setTheme: setThemeState,
    resolvedTheme: resolvedTheme()
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    return { theme: 'system', setTheme: () => {}, resolvedTheme: 'light' }
  }
  return ctx
}
