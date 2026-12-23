import { t } from './i18n'

export type BuildFaceId = 'steve' | 'creeper' | 'zombie' | 'bee'

export const BUILD_FACES: { id: BuildFaceId; label: string }[] = [
  { id: 'steve', label: 'Стив' },
  { id: 'creeper', label: 'Крипер' },
  { id: 'zombie', label: 'Зомби' },
  { id: 'bee', label: 'Пчёлка' },
]

interface FaceDef {
  palette: Record<string, string>
  rows: string[]
}

const FACES: Record<BuildFaceId, FaceDef> = {
  steve: {
    palette: {
      A: '#332411',
      B: '#3f2a15',
      C: '#2b1e0d',
      D: '#241808',
      E: '#9b6349',
      F: '#b3795e',
      G: '#b7836b',
      H: '#aa7259',
      I: '#342512',
      J: '#ffffff',
      K: '#523d89',
      L: '#6a4030',
      M: '#90593f',
      N: '#8f5e3e',
      O: '#492510',
      P: '#774235',
      Q: '#421d0a',
      R: '#815339',
      S: '#94603e',
    },
    rows: [
      'AABBBBAC',
      'DAABBABA',
      'CEFGFHEI',
      'EHFFHHHE',
      'HJKHEKJH',
      'EHHLLHHE',
      'MNOPPQNR',
      'SRQOQORN',
    ],
  },
  creeper: {
    palette: {
      K: '#0c130c',
      D: '#245c1e',
      d: '#3a8531',
      G: '#55b84a',
      l: '#7ad06c',
      M: '#2f7528',
    },
    rows: [
      'lGGdGlGd',
      'GlGGdGlG',
      'GDDlGDDl',
      'GdKlGKdG',
      'lGGddlGG',
      'GldKKdlG',
      'GdKKKKdG',
      'GlDGGDlG',
    ],
  },
  zombie: {
    palette: {
      A: '#3e692d',
      B: '#3b622f',
      C: '#497135',
      D: '#698756',
      E: '#4e7b36',
      F: '#679056',
      G: '#6d955b',
      H: '#799c65',
      I: '#71955b',
      J: '#6f955c',
      K: '#5a7b48',
      L: '#1a1a1a',
      M: '#487532',
      N: '#4a692d',
      O: '#385226',
    },
    rows: [
      'AABBBBBC',
      'ABCDDCBA',
      'EFGHIJFC',
      'DKIIIDKD',
      'KLLIDLLK',
      'EDDBBDDE',
      'AMBNNBMA',
      'BBOOBOAA',
    ],
  },
  bee: {
    palette: {
      Y: '#edc343',
      y: '#fed668',
      o: '#e4ae3b',
      b: '#d08e48',
      K: '#302b37',
      k: '#1e1e28',
      C: '#7cc9d1',
    },
    rows: [
      'yYYYYYYY',
      'YYYYYYYY',
      'YbbYYbbY',
      'YKCYYCKY',
      'YkkYYkkY',
      'YKKYYKKY',
      'YYYooYYY',
      'oYYYYYYo',
    ],
  },
}

interface FaceRun {
  color: string
  d: string
}

function faceRuns(def: FaceDef): FaceRun[] {
  const byColor: Record<string, string[]> = {}
  for (let y = 0; y < 8; y++) {
    const row = def.rows[y]
    let x = 0
    while (x < 8) {
      const ch = row[x]
      let end = x + 1
      while (end < 8 && row[end] === ch) end++
      const color = def.palette[ch]
      if (color) {
        if (!byColor[color]) byColor[color] = []
        byColor[color].push(`M${x} ${y}h${end - x}v1h${x - end}z`)
      }
      x = end
    }
  }
  return Object.keys(byColor).map((color) => ({ color, d: byColor[color].join('') }))
}

const RUNS: Record<BuildFaceId, FaceRun[]> = {
  steve: faceRuns(FACES.steve),
  creeper: faceRuns(FACES.creeper),
  zombie: faceRuns(FACES.zombie),
  bee: faceRuns(FACES.bee),
}

export function isBuildFaceId(value: unknown): value is BuildFaceId {
  return value === 'steve' || value === 'creeper' || value === 'zombie' || value === 'bee'
}

/** Stable default face for a build: the same build keeps its face between launches. */
export function faceForName(name: string): BuildFaceId {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  return BUILD_FACES[(h >>> 0) % BUILD_FACES.length].id
}

const FACE_STORAGE_KEY = 'adequate.buildFaces'
const CUSTOM_STORAGE_KEY = 'adequate.buildIcons'

export type BuildIcon =
  | { kind: 'face'; face: BuildFaceId }
  | { kind: 'custom'; src: string }
  | { kind: 'pack'; src: string }

export interface BuildIconOverrides {
  faces: Record<string, BuildFaceId>
  custom: Record<string, string>
}

export function loadBuildIcons(): BuildIconOverrides {
  const out: BuildIconOverrides = { faces: {}, custom: {} }
  try {
    const rawFaces = localStorage.getItem(FACE_STORAGE_KEY)
    if (rawFaces) {
      const parsed: unknown = JSON.parse(rawFaces)
      if (parsed && typeof parsed === 'object') {
        for (const [name, face] of Object.entries(parsed as Record<string, unknown>)) {
          if (isBuildFaceId(face)) out.faces[name] = face
        }
      }
    }
  } catch {
    // ignore broken storage
  }
  try {
    const rawCustom = localStorage.getItem(CUSTOM_STORAGE_KEY)
    if (rawCustom) {
      const parsed: unknown = JSON.parse(rawCustom)
      if (parsed && typeof parsed === 'object') {
        for (const [name, src] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof src === 'string' && src.indexOf('data:image/') === 0) out.custom[name] = src
        }
      }
    }
  } catch {
    // ignore broken storage
  }
  return out
}

export function saveBuildIcons(overrides: BuildIconOverrides): void {
  try {
    localStorage.setItem(FACE_STORAGE_KEY, JSON.stringify(overrides.faces))
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(overrides.custom))
  } catch {
    // Storage may be unavailable or full — default faces still work.
  }
}

export function buildIconOf(
  profile: { name: string; icon?: string | null },
  overrides: BuildIconOverrides,
): BuildIcon {
  const custom = overrides.custom[profile.name]
  if (custom && custom.indexOf('data:image/') === 0) return { kind: 'custom', src: custom }
  const chosen = overrides.faces[profile.name]
  if (isBuildFaceId(chosen)) return { kind: 'face', face: chosen }
  const raw = profile.icon || ''
  if (raw.indexOf('face:') === 0) {
    const fromProfile = raw.slice(5)
    if (isBuildFaceId(fromProfile)) return { kind: 'face', face: fromProfile }
  }
  if (raw.indexOf('data:image/') === 0) return { kind: 'custom', src: raw }
  if (/^https?:\/\//i.test(raw)) return { kind: 'pack', src: raw }
  return { kind: 'face', face: faceForName(profile.name) }
}

/** A single Minecraft-style pixel face (8×8), drawn crisp at any size. */
export function BuildFace({
  face,
  size = 32,
  className = '',
}: {
  face: BuildFaceId
  size?: number
  className?: string
}) {
  return (
    <svg
      className={`build-face ${className}`}
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {RUNS[face].map((run) => (
        <path key={run.color} d={run.d} fill={run.color} />
      ))}
    </svg>
  )
}

/** Renders either one of the standard pixel faces or a player-supplied image. */
export function BuildIconView({
  icon,
  size = 32,
  className = '',
}: {
  icon: BuildIcon
  size?: number
  className?: string
}) {
  if (icon.kind === 'custom' || icon.kind === 'pack') {
    return (
      <img
        className={`build-face build-icon-img ${className}`}
        src={icon.src}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
    )
  }
  return <BuildFace face={icon.face} size={size} className={className} />
}

const MAX_ICON_FILE_BYTES = 8 * 1024 * 1024

/** Reads an image file, center-crops it to a square and shrinks it to a compact data URL. */
export function readBuildIconFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type || file.type.indexOf('image/') !== 0) {
      reject(new Error(t('Выбери файл изображения')))
      return
    }
    if (file.size > MAX_ICON_FILE_BYTES) {
      reject(new Error(t('Файл больше 8 МБ')))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error(t('Не удалось прочитать файл')))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error(t('Не удалось открыть изображение')))
      image.onload = () => {
        try {
          const side = 128
          const canvas = document.createElement('canvas')
          canvas.width = side
          canvas.height = side
          const context = canvas.getContext('2d')
          if (!context) {
            reject(new Error(t('Не удалось обработать изображение')))
            return
          }
          const sw = image.naturalWidth || image.width
          const sh = image.naturalHeight || image.height
          if (!sw || !sh) {
            reject(new Error(t('Пустое изображение')))
            return
          }
          const crop = Math.min(sw, sh)
          const sx = (sw - crop) / 2
          const sy = (sh - crop) / 2
          context.imageSmoothingEnabled = true
          context.imageSmoothingQuality = 'high'
          context.drawImage(image, sx, sy, crop, crop, 0, 0, side, side)
          const dataUrl = canvas.toDataURL('image/png')
          if (dataUrl.length > 700000) {
            reject(new Error(t('Слишком большой файл значка')))
            return
          }
          resolve(dataUrl)
        } catch {
          reject(new Error(t('Не удалось обработать изображение')))
        }
      }
      image.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}
