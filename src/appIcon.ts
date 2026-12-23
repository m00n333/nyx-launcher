import { hasTauri, setAppIcon } from './api'
import { t } from './i18n'

export interface AppIconPreset {
  id: string
  label: string
}

export const APP_ICON_PRESETS: AppIconPreset[] = [
  { id: '01-night', label: 'Ночная плитка' },
  { id: '02-ink', label: 'Чернила' },
  { id: '03-paper', label: 'Бумага' },
  { id: '04-indigo', label: 'Индиго' },
  { id: '05-outline', label: 'Контур' },
  { id: '06-seal', label: 'Печать' },
  { id: '07-dusk', label: 'Сумерки' },
  { id: '08-pixel', label: 'Пиксель' },
  { id: '09-facet', label: 'Грань' },
  { id: '10-gold', label: 'Золото' },
  { id: '11-frost', label: 'Иней' },
  { id: '12-cutout', label: 'Вырез' },
  { id: '13-nightsky', label: 'Ночное небо' },
  { id: '14-gloss', label: 'Глянец' },
  { id: '15-duotone', label: 'Дуотон' },
  { id: '16-orbit', label: 'Орбита' },
  { id: '17-mono', label: 'Монохром' },
  { id: '18-neon', label: 'Неон' },
]

/** Штатная иконка приложения совпадает с установленной в пакет. */
export const DEFAULT_PRESET_ID = '18-neon'

export type AppIconChoice =
  | { kind: 'preset'; preset: string }
  | { kind: 'custom'; custom: string }

const CHOICE_KEY = 'adequate.appIcon'
const CUSTOM_KEY = 'adequate.appIconCustom'
const PRESET_IDS = new Set(APP_ICON_PRESETS.map((p) => p.id))
const MAX_CUSTOM_CHARS = 1_500_000

export const DEFAULT_APP_ICON: AppIconChoice = { kind: 'preset', preset: DEFAULT_PRESET_ID }

export function loadAppIcon(): AppIconChoice {
  try {
    const raw = localStorage.getItem(CHOICE_KEY)
    if (!raw) return DEFAULT_APP_ICON
    const parsed = JSON.parse(raw) as { kind?: unknown; preset?: unknown }
    if (parsed.kind === 'custom') {
      const custom = localStorage.getItem(CUSTOM_KEY)
      if (custom && custom.startsWith('data:image/png;base64,') && custom.length <= 2_200_000) {
        return { kind: 'custom', custom }
      }
    } else if (parsed.kind === 'preset' && typeof parsed.preset === 'string' && PRESET_IDS.has(parsed.preset)) {
      return { kind: 'preset', preset: parsed.preset }
    }
  } catch {
    // Повреждённое хранилище — просто используем штатную иконку.
  }
  return DEFAULT_APP_ICON
}

export function saveAppIcon(choice: AppIconChoice): void {
  try {
    if (choice.kind === 'custom') {
      localStorage.setItem(CUSTOM_KEY, choice.custom)
      localStorage.setItem(CHOICE_KEY, JSON.stringify({ kind: 'custom' }))
    } else {
      localStorage.setItem(CHOICE_KEY, JSON.stringify({ kind: 'preset', preset: choice.preset }))
      localStorage.removeItem(CUSTOM_KEY)
    }
  } catch {
    throw new Error(t('Не удалось сохранить иконку: недостаточно места в локальном хранилище'))
  }
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(t('Не удалось открыть изображение')))
    }
    img.src = url
  })
}

/** Готовит своё фото: квадрат по центру, скруглённые углы как у штатной иконки, PNG. */
export async function prepareCustomIcon(file: File): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error(t('Выберите файл изображения (PNG, JPEG, WebP)'))
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error(t('Файл слишком большой — выберите изображение до 30 МБ'))
  }
  const img = await loadImageFromFile(file)
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error(t('Не удалось прочитать размеры изображения'))
  }

  // 512 — как у штатной иконки; если PNG получился тяжёлым, пробуем меньше.
  for (const size of [512, 384, 256]) {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(t('Не удалось обработать изображение'))
    const radius = (size * 108) / 512
    ctx.beginPath()
    roundedRectPath(ctx, 0, 0, size, size, radius)
    ctx.clip()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const sx = (img.naturalWidth - side) / 2
    const sy = (img.naturalHeight - side) / 2
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
    const data = canvas.toDataURL('image/png')
    if (!data.startsWith('data:image/png;base64,')) {
      throw new Error(t('Не удалось подготовить иконку'))
    }
    if (data.length <= MAX_CUSTOM_CHARS) return data
  }
  throw new Error(t('Фото слишком большое для сохранения — выберите изображение попроще'))
}

function dataUrlToBase64(dataUrl: string): string {
  const comma = dataUrl.indexOf(',')
  if (comma < 0 || !dataUrl.slice(0, comma).includes(';base64')) {
    throw new Error(t('Повреждённые данные иконки'))
  }
  return dataUrl.slice(comma + 1)
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    const chunk = bytes.subarray(i, i + 0x8000)
    let part = ''
    for (let j = 0; j < chunk.length; j++) part += String.fromCharCode(chunk[j])
    binary += part
  }
  return btoa(binary)
}

async function fetchPresetPngBase64(id: string): Promise<string> {
  if (!PRESET_IDS.has(id)) throw new Error(t('Неизвестный вариант иконки'))
  const res = await fetch(`/app-icons/${id}.png`)
  if (!res.ok) throw new Error(t('Не удалось загрузить иконку ({status})', { status: res.status }))
  const buf = await res.arrayBuffer()
  return bytesToBase64(new Uint8Array(buf))
}

/** Применяет выбор к окну, доку и ярлыку. Штатная иконка сбрасывает overrides. */
export async function applyAppIconChoice(choice: AppIconChoice): Promise<void> {
  if (choice.kind === 'preset' && choice.preset === DEFAULT_PRESET_ID) {
    await setAppIcon('default', null)
    return
  }
  if (choice.kind === 'preset') {
    const png = await fetchPresetPngBase64(choice.preset)
    await setAppIcon(choice.preset, png)
    return
  }
  await setAppIcon('custom', dataUrlToBase64(choice.custom))
}

/** Вызывается один раз при запуске: возвращает сохранённую иконку в окно и док. */
export async function applySavedAppIcon(): Promise<void> {
  if (!hasTauri()) return
  try {
    await applyAppIconChoice(loadAppIcon())
  } catch (e) {
    console.warn('[app_icon]', e)
  }
}
