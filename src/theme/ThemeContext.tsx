import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react'

export type ThemeMode = 'dark' | 'light' | 'system'
export type Accent = 'violet' | 'cyan' | 'emerald' | 'rose' | 'amber'

export const ACCENTS: { id: Accent; label: string; color: string }[] = [
  { id: 'violet', label: 'Violet', color: '#7c5cff' },
  { id: 'cyan', label: 'Ocean', color: '#0ea5e9' },
  { id: 'emerald', label: 'Emerald', color: '#10b981' },
  { id: 'rose', label: 'Rose', color: '#f43f5e' },
  { id: 'amber', label: 'Amber', color: '#f59e0b' },
]

interface ThemeValue {
  mode: ThemeMode
  /** The theme that is actually applied (system resolved). */
  resolved: 'dark' | 'light'
  accent: Accent
  setMode: (mode: ThemeMode) => void
  setAccent: (accent: Accent) => void
}

const MODE_KEY = 'kcc.theme'
const ACCENT_KEY = 'kcc.accent'
const Context = createContext<ThemeValue | null>(null)

const systemPrefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = localStorage.getItem(key)
  return allowed.includes(value as T) ? (value as T) : fallback
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => read(MODE_KEY, ['dark', 'light', 'system'], 'dark'))
  const [accent, setAccent] = useState<Accent>(() => read(ACCENT_KEY, ACCENTS.map((a) => a.id), 'violet'))
  const [systemDark, setSystemDark] = useState(systemPrefersDark)

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = resolved
    root.dataset.accent = accent
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0b0d17' : '#f4f6fc')
  }, [resolved, accent])

  const value = useMemo<ThemeValue>(
    () => ({
      mode,
      resolved,
      accent,
      setMode: (m) => {
        localStorage.setItem(MODE_KEY, m)
        setMode(m)
      },
      setAccent: (a) => {
        localStorage.setItem(ACCENT_KEY, a)
        setAccent(a)
      },
    }),
    [mode, resolved, accent],
  )
  return <Context value={value}>{children}</Context>
}

export function useTheme() {
  const value = use(Context)
  if (!value) throw new Error('useTheme must be used inside ThemeProvider')
  return value
}
