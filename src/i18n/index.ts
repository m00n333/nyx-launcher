import { useSyncExternalStore } from 'react'
import { en } from './locales/en'

export type Locale = 'ru' | 'en' | 'uk' | 'de' | 'es' | 'fr' | 'pt' | 'pl' | 'tr' | 'zh' | 'ja' | 'ko'

export interface LocaleInfo {
  id: Locale
  /** Native language name, never translated. */
  label: string
  /** Short code shown in compact controls. */
  code: string
}

export const LOCALES: LocaleInfo[] = [
  { id: 'ru', label: 'Русский', code: 'RU' },
  { id: 'en', label: 'English', code: 'EN' },
  { id: 'uk', label: 'Українська', code: 'UK' },
  { id: 'de', label: 'Deutsch', code: 'DE' },
  { id: 'es', label: 'Español', code: 'ES' },
  { id: 'fr', label: 'Français', code: 'FR' },
  { id: 'pt', label: 'Português (Brasil)', code: 'PT' },
  { id: 'pl', label: 'Polski', code: 'PL' },
  { id: 'tr', label: 'Türkçe', code: 'TR' },
  { id: 'zh', label: '简体中文', code: 'ZH' },
  { id: 'ja', label: '日本語', code: 'JA' },
  { id: 'ko', label: '한국어', code: 'KO' },
]

type Dict = Record<string, string>

const lazyDicts: Partial<Record<Exclude<Locale, 'ru' | 'en'>, () => Promise<Dict>>> = {
  uk: () => import('./locales/uk').then((m) => m.dict),
  de: () => import('./locales/de').then((m) => m.dict),
  es: () => import('./locales/es').then((m) => m.dict),
  fr: () => import('./locales/fr').then((m) => m.dict),
  pt: () => import('./locales/pt').then((m) => m.dict),
  pl: () => import('./locales/pl').then((m) => m.dict),
  tr: () => import('./locales/tr').then((m) => m.dict),
  zh: () => import('./locales/zh').then((m) => m.dict),
  ja: () => import('./locales/ja').then((m) => m.dict),
  ko: () => import('./locales/ko').then((m) => m.dict),
}

const STORAGE_KEY = 'adequate.locale'
const loaded: Partial<Record<Locale, Dict>> = { ru: {}, en }
const listeners = new Set<() => void>()
let current: Locale = 'ru'
let loading: Partial<Record<Locale, Promise<void>>> = {}

function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && LOCALES.some((l) => l.id === value)
}

function readSavedLocale(): Locale {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (isLocale(raw)) return raw
  } catch {
    // storage disabled — keep the default
  }
  return 'ru'
}

async function ensureLoaded(locale: Locale): Promise<void> {
  if (loaded[locale]) return
  const loader = locale === 'en' ? undefined : lazyDicts[locale as Exclude<Locale, 'ru' | 'en'>]
  if (!loader) return
  if (!loading[locale]) {
    loading[locale] = loader()
      .then((dict) => {
        loaded[locale] = dict
      })
      .finally(() => {
        delete loading[locale]
      })
  }
  await loading[locale]
}

function applyDocumentLocale(locale: Locale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale
    document.documentElement.dataset.locale = locale
  }
}

/** Loads the saved language before the first render. Falls back to Russian on failure. */
export async function initLocale(): Promise<Locale> {
  const saved = readSavedLocale()
  if (saved !== 'ru') {
    try {
      await ensureLoaded(saved)
      current = saved
    } catch {
      current = 'ru'
    }
  }
  applyDocumentLocale(current)
  return current
}

export function getLocale(): Locale {
  return current
}

export async function setLocale(locale: Locale, persist = true): Promise<void> {
  if (!isLocale(locale)) return
  if (locale !== 'ru') {
    try {
      await ensureLoaded(locale)
    } catch {
      return
    }
  }
  current = locale
  applyDocumentLocale(locale)
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // storage disabled — language still applies for this session
    }
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Current interface language; subscribing makes the component re-render after a switch. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale)
}

/**
 * Translates a UI string. The Russian source text is the dictionary key; en is bundled
 * and other languages are lazy chunks. Missing entries safely fall back to the source.
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  let out = key
  if (current !== 'ru') {
    const table = loaded[current]
    const translated = table?.[key] ?? en[key]
    if (translated !== undefined) out = translated
  }
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match))
  }
  return out
}
