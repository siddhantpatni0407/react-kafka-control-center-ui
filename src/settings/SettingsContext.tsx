import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react'

export interface Settings {
  producerUrl: string
  consumerUrl: string
  username: string
  password: string
  /** Persist the password in localStorage instead of sessionStorage. */
  remember: boolean
}

interface SettingsContextValue {
  settings: Settings
  save: (next: Settings) => void
  reset: () => void
}

const KEY = 'kcc.settings'
const PASSWORD_KEY = 'kcc.password'

declare global {
  interface Window {
    /** Written by /config.js; set from container environment variables in Docker. */
    __APP_CONFIG__?: { producerUrl?: string; consumerUrl?: string; adminUsername?: string }
  }
}

// Priority: runtime config (Docker) > build time .env > built-in default. Empty strings are ignored.
const runtime = window.__APP_CONFIG__ ?? {}
const pick = (...values: (string | undefined)[]) => values.find((v) => v !== undefined && v !== '') ?? ''

const defaults: Settings = {
  producerUrl: pick(runtime.producerUrl, import.meta.env.VITE_PRODUCER_URL, 'http://localhost:8081'),
  consumerUrl: pick(runtime.consumerUrl, import.meta.env.VITE_CONSUMER_URL, 'http://localhost:8082'),
  username: pick(runtime.adminUsername, import.meta.env.VITE_ADMIN_USERNAME, 'kafka-admin'),
  password: import.meta.env.VITE_ADMIN_PASSWORD ?? '',
  remember: false,
}

function load(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    const password =
      sessionStorage.getItem(PASSWORD_KEY) ?? localStorage.getItem(PASSWORD_KEY) ?? defaults.password
    return { ...defaults, ...stored, password }
  } catch {
    return defaults
  }
}

function persist(settings: Settings) {
  const { password, ...rest } = settings
  localStorage.setItem(KEY, JSON.stringify(rest))
  sessionStorage.removeItem(PASSWORD_KEY)
  localStorage.removeItem(PASSWORD_KEY)
  // The password is kept in the session only, unless the user explicitly chose to remember it.
  ;(settings.remember ? localStorage : sessionStorage).setItem(PASSWORD_KEY, password)
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load)

  const save = useCallback((next: Settings) => {
    const cleaned = {
      ...next,
      producerUrl: next.producerUrl.trim().replace(/\/+$/, ''),
      consumerUrl: next.consumerUrl.trim().replace(/\/+$/, ''),
      username: next.username.trim(),
    }
    persist(cleaned)
    setSettings(cleaned)
  }, [])

  const reset = useCallback(() => {
    localStorage.removeItem(KEY)
    localStorage.removeItem(PASSWORD_KEY)
    sessionStorage.removeItem(PASSWORD_KEY)
    setSettings(defaults)
  }, [])

  const value = useMemo(() => ({ settings, save, reset }), [settings, save, reset])
  return <SettingsContext value={value}>{children}</SettingsContext>
}

export function useSettings() {
  const context = use(SettingsContext)
  if (!context) throw new Error('useSettings must be used inside SettingsProvider')
  return context
}
