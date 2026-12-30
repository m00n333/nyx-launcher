import { t } from './i18n'

export type SkinId = 'paper' | 'graphite' | 'midnight' | 'cyberpunk' | 'aurora' | 'terracotta'
export type BgMode = 'none' | 'gradient' | 'image'
export type Density = 'compact' | 'standard' | 'spacious'
export type Alignment = 'left' | 'center' | 'right'
export type InterfaceStyle = 'standard' | 'game' | 'motion' | 'material'
export type SidebarMode = 'full' | 'compact'
export type CardsMode = 'grid' | 'list'
export type BorderWidth = 0 | 1 | 2

export interface Skin {
  id: SkinId
  label: string
  /** CSS background for theme cards. */
  preview: string
  bg: string
  panel: string
  text: string
  bgDefault: string
}

export interface AccentPreset {
  id: string
  label: string
  value: string
}

export interface GradientPreset {
  id: string
  label: string
  css: string
}

export const BUTTON_DEFAULTS = {
  navColor: null as string | null,
  navActive: null as string | null,
  navRadius: null as number | null,
  navIcon: 19,
  playColor: null as string | null,
  playRadius: null as number | null,
  playHeight: null as number | null,
  playLook: 'orbit' as 'orbit' | 'solid' | 'gradient',
  playIcon: true,
}

export interface Appearance extends Readonly<typeof BUTTON_DEFAULTS> {
  winter: boolean
  uiStyle: InterfaceStyle
  skin: SkinId
  accent: string
  bgMode: BgMode
  gradient: string
  gradFrom: string
  gradTo: string
  gradAngle: number
  image: string | null
  dim: number
  bgColor: string | null
  panelColor: string | null
  textColor: string | null
  radius: number
  density: Density
  borderWidth: BorderWidth
  borderOpacity: number
  panelOpacity: number
  panelBlur: number
  bgBlur: number
  sidebar: SidebarMode
  cards: CardsMode
  menuAlign: Alignment
  actionsAlign: Alignment
  formsAlign: Alignment
}

export const SKINS: Skin[] = [
  {
    id: 'paper',
    label: 'Бумага',
    preview: 'radial-gradient(120% 100% at 15% 0%, #fdfbf6 0%, transparent 58%), linear-gradient(145deg, #efe9de, #dfd5c5)',
    bg: '#efece4',
    panel: '#fbfaf6',
    text: '#15161a',
    bgDefault: 'none',
  },
  {
    id: 'graphite',
    label: 'Графит',
    preview: 'radial-gradient(110% 90% at 82% 8%, #33363d 0%, transparent 56%), linear-gradient(150deg, #1b1d21, #0b0c0e)',
    bg: '#0f1012',
    panel: '#17181b',
    text: '#f4f3ef',
    bgDefault: 'none',
  },
  {
    id: 'midnight',
    label: 'Полночная синяя',
    preview: 'radial-gradient(105% 85% at 84% 4%, #2f4e9c 0%, transparent 58%), linear-gradient(150deg, #12213f, #070c18)',
    bg: '#090f1d',
    panel: '#111b2e',
    text: '#eef3ff',
    bgDefault:
      'radial-gradient(1100px 620px at 84% -10%, rgba(64, 120, 255, 0.16), transparent 62%), ' +
      'radial-gradient(900px 560px at -5% 112%, rgba(59, 130, 246, 0.1), transparent 60%), ' +
      'linear-gradient(180deg, #0b1222, #090e1a)',
  },
  {
    id: 'cyberpunk',
    label: 'Киберпанк',
    preview: 'radial-gradient(95% 80% at 82% 8%, rgba(255, 70, 196, 0.55) 0%, transparent 56%), radial-gradient(90% 80% at 10% 95%, rgba(0, 229, 255, 0.42) 0%, transparent 58%), linear-gradient(150deg, #1b102c, #0a0712)',
    bg: '#0d0916',
    panel: '#181026',
    text: '#f7f1ff',
    bgDefault:
      'repeating-linear-gradient(0deg, rgba(0, 229, 255, 0.03) 0 1px, transparent 1px 46px), ' +
      'repeating-linear-gradient(90deg, rgba(255, 46, 196, 0.028) 0 1px, transparent 1px 46px), ' +
      'radial-gradient(900px 560px at 88% -12%, rgba(255, 46, 196, 0.18), transparent 60%), ' +
      'radial-gradient(820px 520px at 0% 112%, rgba(0, 229, 255, 0.14), transparent 58%), ' +
      'linear-gradient(180deg, #110b1c, #0b0813)',
  },
  {
    id: 'aurora',
    label: 'Аврора',
    preview:
      'radial-gradient(100% 82% at 78% 8%, rgba(86, 255, 200, 0.58), transparent 56%), ' +
      'radial-gradient(85% 80% at 8% 94%, rgba(126, 108, 255, 0.5), transparent 60%), ' +
      'linear-gradient(150deg, #0a211c, #06110f)',
    bg: '#061411',
    panel: '#0c211c',
    text: '#eafff6',
    bgDefault:
      'radial-gradient(1100px 620px at 82% -12%, rgba(62, 230, 168, 0.2), transparent 60%), ' +
      'radial-gradient(900px 560px at 8% 110%, rgba(124, 108, 255, 0.15), transparent 60%), ' +
      'radial-gradient(760px 480px at 56% 46%, rgba(66, 184, 255, 0.07), transparent 64%), ' +
      'linear-gradient(165deg, #081c18, #05110f 58%, #071513)',
  },
  {
    id: 'terracotta',
    label: 'Терракота',
    preview:
      'radial-gradient(95% 85% at 84% 6%, rgba(226, 128, 89, 0.58), transparent 60%), ' +
      'radial-gradient(90% 80% at 4% 100%, rgba(190, 146, 86, 0.34), transparent 62%), ' +
      'linear-gradient(150deg, #fcf2e5, #ead7c2)',
    bg: '#f3e7da',
    panel: '#fff9f2',
    text: '#2b1b12',
    bgDefault:
      'radial-gradient(1100px 620px at 88% -10%, rgba(224, 126, 88, 0.17), transparent 60%), ' +
      'radial-gradient(900px 560px at -6% 112%, rgba(184, 138, 82, 0.13), transparent 62%), ' +
      'linear-gradient(175deg, #f9efe3, #f0e0cf)',
  },
]

export const ACCENTS: AccentPreset[] = [
  { id: 'blue', label: 'Синий', value: '#2f63e6' },
  { id: 'moss', label: 'Мох', value: '#84c25f' },
  { id: 'teal', label: 'Бирюза', value: '#16b8a6' },
  { id: 'amethyst', label: 'Аметист', value: '#a855f7' },
  { id: 'amber', label: 'Янтарь', value: '#f0a22e' },
  { id: 'rose', label: 'Роза', value: '#f0568c' },
]

export const GRADIENTS: GradientPreset[] = [
  { id: 'midnight', label: 'Полночь', css: 'linear-gradient(135deg, #0f172a 0%, #312e81 50%, #0b1120 100%)' },
  { id: 'aurora', label: 'Аврора', css: 'linear-gradient(135deg, #06211c 0%, #0e4f4a 42%, #1b2a63 100%)' },
  { id: 'sunset', label: 'Закат', css: 'linear-gradient(135deg, #2b1118 0%, #6b2436 45%, #2a1640 100%)' },
  { id: 'neon', label: 'Неон', css: 'linear-gradient(135deg, #190a2e 0%, #571a6e 45%, #0b2250 100%)' },
  { id: 'ember', label: 'Уголь', css: 'linear-gradient(160deg, #201916 0%, #3a2418 45%, #14100e 100%)' },
  { id: 'graphite', label: 'Графит', css: 'linear-gradient(160deg, #222227 0%, #121214 50%, #1d1f26 100%)' },
]

export const DEFAULT_APPEARANCE: Appearance = {
  winter: false,
  ...BUTTON_DEFAULTS,
  uiStyle: 'standard',
  skin: 'paper',
  accent: '#2f63e6',
  bgMode: 'none',
  gradient: 'midnight',
  gradFrom: '#1b2a4a',
  gradTo: '#0b1120',
  gradAngle: 135,
  image: null,
  dim: 45,
  bgColor: null,
  panelColor: null,
  textColor: null,
  radius: 12,
  density: 'standard',
  borderWidth: 1,
  borderOpacity: 9,
  panelOpacity: 100,
  panelBlur: 0,
  bgBlur: 0,
  sidebar: 'full',
  cards: 'grid',
  menuAlign: 'left',
  actionsAlign: 'left',
  formsAlign: 'right',
}

const STORAGE_KEY = 'adequate.appearance'
const OLD_THEME_KEY = 'adequate.theme'
const OLD_THEME_ACCENTS: Record<string, string> = {
  blue: '#2f63e6',
  moss: '#84c25f',
  teal: '#16b8a6',
  amethyst: '#a855f7',
  amber: '#f0a22e',
  rose: '#f0568c',
}
const MAX_IMAGE_CHARS = 1_350_000
const MAX_DIM = 85
const DARK_INK = '#0b0b0e'

// ---------------------------------------------------------------- color math

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function px(n: number): string {
  return `${Math.round(n * 100) / 100}px`
}

export function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const m = value.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return fallback
  const raw = m[1].toLowerCase()
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw
  return `#${full}`
}

function optionalHex(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim())) return null
  return sanitizeHex(value, '#000000')
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = sanitizeHex(hex, '#000000').slice(1)
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)]
}

function toHex(r: number, g: number, b: number): string {
  const part = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const k = clamp(t, 0, 1)
  return toHex(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k)
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

/** Text/icon color with the better contrast on top of the given accent fill. */
export function accentInk(hex: string): string {
  const clean = sanitizeHex(hex, DEFAULT_APPEARANCE.accent)
  return contrastRatio(clean, '#ffffff') >= contrastRatio(clean, DARK_INK) ? '#ffffff' : DARK_INK
}

/** Shift a color toward white/black until it reads on the surface (4.5:1 target). */
function readableTone(base: string, surface: string, start: number): string {
  const target = luminance(surface) > 0.35 ? '#000000' : '#ffffff'
  let candidate = mix(base, target, start)
  if (contrastRatio(candidate, surface) >= 4.5) return candidate
  for (let i = 1; i <= 10; i++) {
    candidate = mix(base, target, Math.min(1, start + ((1 - start) * i) / 10))
    if (contrastRatio(candidate, surface) >= 4.5) return candidate
  }
  return candidate
}

export function effectiveColors(
  a: Pick<Appearance, 'skin' | 'bgColor' | 'panelColor' | 'textColor'>,
): { bg: string; panel: string; text: string } {
  const skin = SKINS.find((s) => s.id === a.skin) || SKINS[0]
  return {
    bg: a.bgColor ?? skin.bg,
    panel: a.panelColor ?? skin.panel,
    text: a.textColor ?? skin.text,
  }
}

export function customGradientCss(a: Pick<Appearance, 'gradFrom' | 'gradTo' | 'gradAngle'>): string {
  return `linear-gradient(${Math.round(a.gradAngle)}deg, ${a.gradFrom}, ${a.gradTo})`
}

// ---------------------------------------------------------------- state

function numberIn(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? clamp(Math.round(n), min, max) : fallback
}

function alignment(value: unknown, fallback: Alignment): Alignment {
  return value === 'left' || value === 'center' || value === 'right' ? value : fallback
}

export function normalizeAppearance(raw: unknown): Appearance {
  const src = raw && typeof raw === 'object' ? (raw as Partial<Appearance>) : {}
  // The previous third layout was saved as 'simple' in v1 themes and local storage.
  const savedStyle: unknown = src.uiStyle
  const uiStyle = savedStyle === 'simple' ? 'motion' : savedStyle
  const skin = SKINS.some((s) => s.id === src.skin) ? (src.skin as SkinId) : DEFAULT_APPEARANCE.skin
  const accent = sanitizeHex(src.accent, DEFAULT_APPEARANCE.accent)
  const bgMode: BgMode = src.bgMode === 'gradient' || src.bgMode === 'image' ? src.bgMode : 'none'
  const gradient =
    src.gradient === 'custom' || GRADIENTS.some((g) => g.id === src.gradient)
      ? (src.gradient as string)
      : DEFAULT_APPEARANCE.gradient
  const gradFrom = sanitizeHex(src.gradFrom, DEFAULT_APPEARANCE.gradFrom)
  const gradTo = sanitizeHex(src.gradTo, DEFAULT_APPEARANCE.gradTo)
  const angleRaw = Number(src.gradAngle)
  const gradAngle = Number.isFinite(angleRaw) ? ((Math.round(angleRaw) % 360) + 360) % 360 : DEFAULT_APPEARANCE.gradAngle
  const image =
    typeof src.image === 'string' &&
    /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(src.image) &&
    src.image.length <= MAX_IMAGE_CHARS + 1000
      ? src.image
      : null
  const dim = numberIn(src.dim, 0, MAX_DIM, DEFAULT_APPEARANCE.dim)
  const bw = Number(src.borderWidth)
  const borderWidth: BorderWidth =
    bw === 0 ? 0 : bw === 2 ? 2 : bw === 1 ? 1 : DEFAULT_APPEARANCE.borderWidth
  const density: Density =
    src.density === 'compact' || src.density === 'standard' || src.density === 'spacious'
      ? src.density
      : DEFAULT_APPEARANCE.density
  const sidebar: SidebarMode =
    src.sidebar === 'full' || src.sidebar === 'compact' ? src.sidebar : DEFAULT_APPEARANCE.sidebar
  const cards: CardsMode = src.cards === 'grid' || src.cards === 'list' ? src.cards : DEFAULT_APPEARANCE.cards

  return {
    navColor: optionalHex(src.navColor),
    navActive: optionalHex(src.navActive),
    navRadius: typeof src.navRadius === 'number' ? numberIn(src.navRadius, 0, 32, 12) : null,
    navIcon: numberIn(src.navIcon, 15, 24, 19),
    playColor: optionalHex(src.playColor),
    playRadius: typeof src.playRadius === 'number' ? numberIn(src.playRadius, 0, 40, 12) : null,
    playHeight: typeof src.playHeight === 'number' ? numberIn(src.playHeight, 44, 80, 56) : null,
    playLook: src.playLook === 'solid' || src.playLook === 'gradient' ? src.playLook : 'orbit',
    playIcon: src.playIcon !== false,
    winter: src.winter === true,
    uiStyle: uiStyle === 'game' || uiStyle === 'motion' || uiStyle === 'material' ? uiStyle : DEFAULT_APPEARANCE.uiStyle,
    skin,
    accent,
    bgMode,
    gradient,
    gradFrom,
    gradTo,
    gradAngle,
    image,
    dim,
    bgColor: optionalHex(src.bgColor),
    panelColor: optionalHex(src.panelColor),
    textColor: optionalHex(src.textColor),
    radius: numberIn(src.radius, 0, 20, DEFAULT_APPEARANCE.radius),
    density,
    borderWidth,
    borderOpacity: numberIn(src.borderOpacity, 0, 30, DEFAULT_APPEARANCE.borderOpacity),
    panelOpacity: numberIn(src.panelOpacity, 50, 100, DEFAULT_APPEARANCE.panelOpacity),
    panelBlur: numberIn(src.panelBlur, 0, 24, DEFAULT_APPEARANCE.panelBlur),
    bgBlur: numberIn(src.bgBlur, 0, 24, DEFAULT_APPEARANCE.bgBlur),
    sidebar,
    cards,
    menuAlign: alignment(src.menuAlign, DEFAULT_APPEARANCE.menuAlign),
    actionsAlign: alignment(src.actionsAlign, DEFAULT_APPEARANCE.actionsAlign),
    formsAlign: alignment(src.formsAlign, DEFAULT_APPEARANCE.formsAlign),
  }
}

/** Picks a theme preset and drops bespoke colors so the full palette applies. */
export function withSkinPreset(input: Appearance, skin: SkinId): Appearance {
  return { ...normalizeAppearance(input), skin, bgColor: null, panelColor: null, textColor: null }
}

export function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return normalizeAppearance(JSON.parse(raw))
    const old = localStorage.getItem(OLD_THEME_KEY)
    if (!old) return { ...DEFAULT_APPEARANCE, uiStyle: 'game' }
    if (old && OLD_THEME_ACCENTS[old]) {
      return { ...DEFAULT_APPEARANCE, accent: OLD_THEME_ACCENTS[old] }
    }
  } catch {
    // broken JSON or storage disabled — fall back to defaults
  }
  return { ...DEFAULT_APPEARANCE }
}

export function saveAppearance(a: Appearance): void {
  const clean = normalizeAppearance(a)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean))
  } catch {
    throw new Error(t('Не удалось сохранить оформление: локальное хранилище переполнено'))
  }
}

// ---------------------------------------------------------------- apply

function backgroundLayer(a: Appearance): string {
  if (a.bgMode === 'image' && a.image) return `url("${a.image}")`
  if (a.bgMode === 'gradient') {
    if (a.gradient === 'custom') return customGradientCss(a)
    const preset = GRADIENTS.find((g) => g.id === a.gradient)
    if (preset) return preset.css
  }
  return ''
}

export function applyAppearance(input: Appearance): void {
  const a = normalizeAppearance(input)
  const root = document.documentElement
  root.dataset.winter = String(a.winter)
  root.dataset.uiStyle = a.uiStyle
  root.dataset.skin = a.skin
  root.dataset.navCustom = String(!!a.navColor)
  root.dataset.navHighlight = String(!!a.navActive || !!a.navColor)
  root.dataset.playLook = a.playLook
  root.dataset.playIcon = String(a.playIcon)
  root.dataset.density = a.density
  root.dataset.sidebar = a.sidebar
  root.dataset.cards = a.cards
  delete root.dataset.theme

  const skin = SKINS.find((s) => s.id === a.skin) || SKINS[0]
  const { bg: base, panel: surface, text } = effectiveColors(a)
  const accent = a.accent
  // Derive tones at render time so switching styles never rewrites the user's palette.
  const material = a.uiStyle === 'material'
  const bg = material && !a.bgColor ? mix(base, accent, .045) : base
  const panel = material && !a.panelColor ? mix(surface, accent, .085) : surface

  const panelOpacity = clamp(a.panelOpacity, 50, 100) / 100
  const borderOpacity = clamp(a.borderOpacity, 0, 30)
  const light = luminance(panel) > 0.35
  const lightPage = luminance(bg) > 0.35
  const ink = accentInk(accent)
  const radius = clamp(Math.round(a.radius), 0, 20)
  const lineW = a.borderWidth === 0 ? 0 : a.borderWidth === 2 ? 2 : 1
  const okBase = light ? '#1f8a57' : '#4cc38a'
  const dangerBase = light ? '#c6363c' : '#f0565b'
  const warnBase = light ? '#9a640f' : '#e3a94a'
  const bgBlur = a.bgMode === 'image' && a.image ? clamp(Math.round(a.bgBlur), 0, 24) : 0
  const panelFilter =
    panelOpacity < 1 && a.panelBlur > 0
      ? `blur(${clamp(Math.round(a.panelBlur), 0, 24)}px) saturate(1.08)`
      : 'none'

  // The navigation rail is always an ink block: deep dark on light themes, deeper than
  // the window on dark themes. Text on it is derived from the same palette.
  const railBg = material ? mix(panel, accent, .04) : lightPage ? mix(text, '#0b0b0e', 0.04) : mix(bg, '#000000', 0.32)
  const railDark = luminance(railBg) < 0.35
  const railText = material ? text : railDark
    ? lightPage
      ? mix(panel, '#ffffff', 0.5)
      : mix(text, '#ffffff', 0.12)
    : mix(panel, '#000000', 0.85)

  const activeRail = a.navActive ?? (material ? mix(railBg, accent, .24) : accent)
  const play = a.playColor ?? accent
  const playInk = accentInk(play)
  const nav = a.navColor ?? railBg
  const navText = a.navColor ? accentInk(nav) : railText
  const vars: Record<string, string> = {
    '--nav-bg': nav,
    '--nav-active': a.navActive ?? accent,
    '--nav-active-ink': accentInk(a.navActive ?? accent),
    '--nav-ink': navText,
    '--nav-muted': mix(navText, nav, .32),
    '--nav-radius': a.navRadius === null ? (material ? '100px' : 'calc(var(--radius-sm) + 2px)') : px(a.navRadius),
    '--nav-icon': px(a.navIcon),
    '--play-color': play,
    '--play-ink': playInk,
    '--play-tone': mix(play, playInk === DARK_INK ? '#ffffff' : '#000000', .27),
    '--play-radius': a.playRadius === null ? (material ? '100px' : 'var(--radius)') : px(a.playRadius),
    '--play-height': a.playHeight === null ? 'calc(var(--control-h) + 16px)' : px(a.playHeight),
    '--menu-align': a.menuAlign,
    '--actions-align': a.actionsAlign === 'center' ? 'center' : a.actionsAlign === 'right' ? 'flex-end' : 'flex-start',
    '--forms-align': a.formsAlign === 'center' ? 'center' : a.formsAlign === 'right' ? 'flex-end' : 'flex-start',
    '--rail': railBg,
    '--rail-text': railText,
    '--rail-muted': mix(railText, railBg, 0.42),
    '--rail-faint': mix(railText, railBg, 0.5),
    '--rail-line': rgba(railText, 0.14),
    '--rail-hover': rgba(railText, 0.08),
    '--rail-active': activeRail,
    '--rail-active-ink': accentInk(activeRail),

    '--bg': bg,
    '--bg-default': material ? 'none' : skin.bgDefault,
    '--surface': rgba(panel, panelOpacity),
    '--surface-2': rgba(mix(panel, text, 0.06), panelOpacity),
    '--surface-3': rgba(mix(panel, text, 0.12), panelOpacity),
    '--overlay': rgba(mix(panel, text, 0.06), Math.max(panelOpacity, 0.94)),
    '--well': mix(bg, '#000000', lightPage ? 0.05 : 0.3),
    '--line': rgba(text, borderOpacity / 100),
    '--line-strong': rgba(text, Math.min(50, borderOpacity * 1.75) / 100),
    '--hover': rgba(text, 0.06),
    '--text': text,
    '--text-2': mix(text, bg, 0.24),
    '--muted': mix(text, bg, 0.34),
    '--faint': mix(text, bg, 0.4),

    '--accent': accent,
    '--accent-strong': ink === DARK_INK ? mix(accent, '#ffffff', 0.08) : mix(accent, '#000000', 0.1),
    '--accent-ink': ink,
    '--accent-text': readableTone(accent, panel, light ? 0.35 : 0.6),
    '--accent-text-strong': readableTone(accent, panel, light ? 0.55 : 0.82),
    '--accent-soft': rgba(accent, light ? 0.12 : 0.14),
    '--accent-line': rgba(accent, 0.4),
    '--accent-ring': rgba(accent, 0.3),
    '--accent-selection': rgba(accent, 0.4),
    '--accent-toast-bg': mix(accent, panel, 0.82),
    '--accent-toast-line': rgba(accent, 0.46),
    '--danger-toast-bg': mix(dangerBase, panel, light ? 0.86 : 0.82),
    '--cube-top': mix(accent, '#ffffff', 0.24),
    '--cube-left': accent,
    '--cube-right': mix(accent, '#000000', 0.34),

    '--ok': okBase,
    '--ok-soft': rgba(okBase, light ? 0.12 : 0.14),
    '--ok-line': rgba(okBase, light ? 0.36 : 0.34),
    '--ok-text': readableTone(okBase, panel, light ? 0.25 : 0.48),
    '--danger': dangerBase,
    '--danger-ink': accentInk(dangerBase),
    '--danger-soft': rgba(dangerBase, light ? 0.12 : 0.14),
    '--danger-line': rgba(dangerBase, 0.36),
    '--danger-text': readableTone(dangerBase, panel, light ? 0.25 : 0.45),
    '--warn': warnBase,
    '--warn-soft': rgba(warnBase, light ? 0.12 : 0.14),
    '--warn-line': rgba(warnBase, 0.36),
    '--warn-text': readableTone(warnBase, panel, light ? 0.25 : 0.45),

    '--line-w': `${lineW}px`,
    '--radius-xs': px(Math.round(radius / 2)),
    '--radius-sm': px(Math.round((radius * 2) / 3)),
    '--radius': px(radius),
    '--radius-lg': px(Math.round((radius * 4) / 3)),
    '--panel-filter': panelFilter,
    '--bg-blur': px(bgBlur),
    '--bg-filter': bgBlur ? 'blur(' + px(bgBlur) + ')' : 'none',
  }
  for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value)
  root.style.colorScheme = light ? 'light' : 'dark'

  const layer = backgroundLayer(a)
  if (layer) {
    root.style.setProperty('--bg-custom', layer)
    root.style.setProperty('--bg-dim', String(clamp(a.dim, 0, MAX_DIM) / 100))
  } else {
    root.style.removeProperty('--bg-custom')
    root.style.setProperty('--bg-dim', '0')
  }
}

// ---------------------------------------------------------------- image upload

export async function compressImageFile(file: File, maxSide = 1920): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(t('Выбери файл изображения: PNG, JPG или WebP'))
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.decoding = 'async'
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error(t('Не удалось прочитать изображение')))
      el.src = url
    })
    const srcW = img.naturalWidth || 1
    const srcH = img.naturalHeight || 1
    let scale = Math.min(1, maxSide / Math.max(srcW, srcH))
    let quality = 0.82
    const canvas = document.createElement('canvas')
    for (let attempt = 0; attempt < 7; attempt++) {
      const w = Math.max(1, Math.round(srcW * scale))
      const h = Math.max(1, Math.round(srcH * scale))
      canvas.width = w
      canvas.height = h
      const g = canvas.getContext('2d')
      if (!g) throw new Error(t('Не удалось подготовить изображение'))
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.drawImage(img, 0, 0, w, h)
      let out = canvas.toDataURL('image/webp', quality)
      if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', quality)
      canvas.width = 0
      if (out.length <= MAX_IMAGE_CHARS) return out
      if (attempt < 2) {
        quality = Math.max(0.48, quality - 0.12)
      } else {
        scale *= 0.74
      }
    }
    throw new Error(t('Изображение слишком большое для локального хранилища — выбери файл поменьше'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
