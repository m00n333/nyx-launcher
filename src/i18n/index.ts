import { useSyncExternalStore } from 'react'
import { en } from './locales/en'

export const LOCALES = [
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
  { id: 'it', label: 'Italiano', code: 'IT' },
  { id: 'nl', label: 'Nederlands', code: 'NL' },
  { id: 'cs', label: 'Čeština', code: 'CS' },
  { id: 'sk', label: 'Slovenčina', code: 'SK' },
  { id: 'da', label: 'Dansk', code: 'DA' },
  { id: 'sv', label: 'Svenska', code: 'SV' },
  { id: 'nb', label: 'Norsk bokmål', code: 'NB' },
  { id: 'fi', label: 'Suomi', code: 'FI' },
  { id: 'hu', label: 'Magyar', code: 'HU' },
  { id: 'ro', label: 'Română', code: 'RO' },
  { id: 'bg', label: 'Български', code: 'BG' },
  { id: 'el', label: 'Ελληνικά', code: 'EL' },
  { id: 'id', label: 'Bahasa Indonesia', code: 'ID' },
  { id: 'vi', label: 'Tiếng Việt', code: 'VI' },
  { id: 'ca', label: 'Català', code: 'CA' },
  { id: 'et', label: 'Eesti', code: 'ET' },
  { id: 'lt', label: 'Lietuvių', code: 'LT' },
  { id: 'lv', label: 'Latviešu', code: 'LV' },
  { id: 'sl', label: 'Slovenščina', code: 'SL' },
  { id: 'ms', label: 'Bahasa Melayu', code: 'MS' },
] as const

export type LocaleInfo = typeof LOCALES[number]
export type Locale = LocaleInfo['id']

type Dict = Record<string, string>

const lazyDicts: Record<Exclude<Locale, 'ru' | 'en'>, () => Promise<Dict>> = {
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
  it: () => import('./locales/it').then((m) => m.dict),
  nl: () => import('./locales/nl').then((m) => m.dict),
  cs: () => import('./locales/cs').then((m) => m.dict),
  sk: () => import('./locales/sk').then((m) => m.dict),
  da: () => import('./locales/da').then((m) => m.dict),
  sv: () => import('./locales/sv').then((m) => m.dict),
  nb: () => import('./locales/nb').then((m) => m.dict),
  fi: () => import('./locales/fi').then((m) => m.dict),
  hu: () => import('./locales/hu').then((m) => m.dict),
  ro: () => import('./locales/ro').then((m) => m.dict),
  bg: () => import('./locales/bg').then((m) => m.dict),
  el: () => import('./locales/el').then((m) => m.dict),
  id: () => import('./locales/id').then((m) => m.dict),
  vi: () => import('./locales/vi').then((m) => m.dict),
  ca: () => import('./locales/ca').then((m) => m.dict),
  et: () => import('./locales/et').then((m) => m.dict),
  lt: () => import('./locales/lt').then((m) => m.dict),
  lv: () => import('./locales/lv').then((m) => m.dict),
  sl: () => import('./locales/sl').then((m) => m.dict),
  ms: () => import('./locales/ms').then((m) => m.dict),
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
  if (locale === 'ru' || locale === 'en') return
  const loader = lazyDicts[locale]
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
  current = 'ru'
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
