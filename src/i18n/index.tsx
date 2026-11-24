/* eslint-disable react-refresh/only-export-components -- Provider, hooks and locale helpers share this module. */
import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { messages, type MessageKey } from './messages'

export type Locale = keyof typeof messages
export type LanguagePreference = 'auto' | Locale
export type CanvasLanguage = {
  preference: LanguagePreference
  onPreferenceChange: (preference: LanguagePreference) => void
}
const storageKey = 'infinity-canvas-language'
const changeEvent = 'infinity-canvas-languagechange'
let memoryPreference: LanguagePreference = 'auto'

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'auto' || value === 'en' || value === 'zh-Hant' || value === 'zh-Hans'
}
export function resolveLocale(preference: LanguagePreference, languages: readonly string[]): Locale {
  if (preference !== 'auto') return preference
  for (const language of languages) {
    if (/^zh(?:-|$)/i.test(language)) return /(?:Hant|TW|HK|MO)(?:-|$)/i.test(language) ? 'zh-Hant' : 'zh-Hans'
    if (/^en(?:-|$)/i.test(language)) return 'en'
  }
  return 'en'
}
function readPreference(): LanguagePreference {
  try {
    const saved = localStorage.getItem(storageKey)
    return isLanguagePreference(saved) ? saved : 'auto'
  } catch { return memoryPreference }
}
function subscribe(notify: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) notify() }
  window.addEventListener('storage', storage)
  window.addEventListener('languagechange', notify)
  window.addEventListener(changeEvent, notify)
  return () => {
    window.removeEventListener('storage', storage)
    window.removeEventListener('languagechange', notify)
    window.removeEventListener(changeEvent, notify)
  }
}
const browserSnapshot = () => JSON.stringify([readPreference(), navigator.languages])
const serverSnapshot = () => '["auto",["en"]]'
type Translate = (key: MessageKey, values?: Record<string, string | number>) => string
const LanguageContext = createContext<{
  preference: LanguagePreference; locale: Locale; setPreference: (value: LanguagePreference) => void; t: Translate
} | null>(null)

/** Optional controlled language is supplied by a consumer; standalone preferences stay local. */
export function CanvasLanguageProvider({ children, language }: { children: ReactNode; language?: CanvasLanguage }) {
  const snapshot = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot)
  const [localPreference, languages] = JSON.parse(snapshot) as [LanguagePreference, string[]]
  const preference = language?.preference ?? localPreference
  const locale = resolveLocale(preference, languages)
  const setPreference = (value: LanguagePreference) => {
    if (language) { language.onPreferenceChange(value); return }
    memoryPreference = value
    try { localStorage.setItem(storageKey, value) } catch { /* Retain the session preference. */ }
    window.dispatchEvent(new Event(changeEvent))
  }
  const t = useCallback<Translate>((key, values) => {
    const template = messages[locale][key]
    return template.replace(/\{(\w+)\}/g, (token, name: string) => String(values?.[name] ?? token))
  }, [locale])
  useEffect(() => { document.documentElement.lang = locale }, [locale])
  return <LanguageContext.Provider value={{ preference, locale, setPreference, t }}>{children}</LanguageContext.Provider>
}
export function useCanvasLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('CanvasLanguageProvider is required')
  return context
}
