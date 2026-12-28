import { expect, test } from 'bun:test'
import { getLocale, initLocale, LOCALES, setLocale, t } from '../src/i18n'
import { en } from '../src/i18n/locales/en'
import { filterLanguages } from '../src/screens/LanguageSection'
import { extractKeys } from './i18n-extract.mjs'

const slots = s => (s.match(/\{\w+\}/g) ?? []).sort().join(',')

test('each language loads offline and has every UI string with intact placeholders', async () => {
  const ids = LOCALES.map(l => l.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect([...extractKeys().keys()].filter(key => !(key in en))).toEqual([])
  try {
    for (const id of ids) {
      await setLocale(id, false)
      expect(getLocale()).toBe(id)
      if (id === 'ru') continue
      const dict = id === 'en' ? en : (await import(`../src/i18n/locales/${id}.ts`)).dict
      expect(Object.keys(dict).sort()).toEqual(Object.keys(en).sort())
      const invalid = Object.keys(en).filter(key => !dict[key]?.trim() || slots(key) !== slots(dict[key]) || t(key) !== dict[key])
      expect({ id, invalid }).toEqual({ id, invalid: [] })
      expect(t('Настройки: {name}', { name: 'Nyx' })).toContain('Nyx')
    }
  } finally { await setLocale('ru', false) }
})

test('language search matches codes, endonyms, accents and translated names', () => {
  for (const [query, id] of [['  CS ', 'cs'], ['cestina', 'cs'], ['Tiếng Việt', 'vi'], ['suomi', 'fi'], ['грече', 'el'], ['Dutch', 'nl'], ['Norsk', 'nb'], ['中文', 'zh']]) {
    expect(filterLanguages(query, 'ru').map(l => l.id)).toContain(id)
  }
  expect(filterLanguages('  ', 'ru')).toEqual(LOCALES)
  expect(filterLanguages('zzzzzz', 'en')).toEqual([])
})

test('saved language is reloaded and invalid locale falls back to Russian', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) },
  })
  try {
    await setLocale('it')
    expect(values.get('adequate.locale')).toBe('it')
    await setLocale('ru', false)
    expect(await initLocale()).toBe('it')
    expect(t('Играть')).toBe('Gioca')
    values.set('adequate.locale', 'invalid')
    expect(await initLocale()).toBe('ru')
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved)
    else delete globalThis.localStorage
    await setLocale('ru', false)
  }
})
