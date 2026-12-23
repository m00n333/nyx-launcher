import { normalizeAppearance, type Appearance } from '../../appearance'
import { t } from '../../i18n'

export const THEME_FILE_FORMAT = 'nodra-theme'
export const THEME_FILE_VERSION = 1
export const MAX_THEME_FILE_BYTES = 2_000_000

export function serializeTheme(a: Appearance): string {
  return JSON.stringify(
    {
      format: THEME_FILE_FORMAT,
      version: THEME_FILE_VERSION,
      appearance: normalizeAppearance(a),
    },
    null,
    2,
  )
}

export function parseThemeFile(text: string): Appearance {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(t('Файл темы повреждён: это не JSON'))
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(t('Файл темы повреждён: неверный формат'))
  }
  const obj = raw as { format?: unknown; version?: unknown; appearance?: unknown }
  if (obj.format !== THEME_FILE_FORMAT) {
    throw new Error(t('Это не файл темы Nyx'))
  }
  if (obj.version !== THEME_FILE_VERSION) {
    throw new Error(t('Неподдерживаемая версия файла темы: {version}', { version: String(obj.version) }))
  }
  if (!obj.appearance || typeof obj.appearance !== 'object' || Array.isArray(obj.appearance)) {
    throw new Error(t('В файле темы нет настроек оформления'))
  }
  return normalizeAppearance(obj.appearance)
}

export function readThemeFile(file: File): Promise<Appearance> {
  if (file.size > MAX_THEME_FILE_BYTES) {
    return Promise.reject(new Error(t('Файл темы больше 2 МБ')))
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        resolve(parseThemeFile(String(reader.result || '')))
      } catch (e) {
        reject(e)
      }
    }
    reader.onerror = () => reject(new Error(t('Не удалось прочитать файл темы')))
    reader.readAsText(file)
  })
}

export function downloadTheme(a: Appearance): void {
  const blob = new Blob([serializeTheme(a)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nyx-theme.json'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
