export const tiles = ['clock', 'photo', 'calendar'] as const
export type Tile = typeof tiles[number]
export const faces = ['Nyx', 'Material You', 'Stretch', 'Glass', 'Mono'] as const
export type Options = {
  width: number, height: number, zone: string, face: typeof faces[number],
  opacity: number, date: boolean, ink: string, background: string, weight: number,
  image: string, radius: number, focus: number
}
export type Size = Pick<Options, 'width' | 'height'>
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(x)))
const hex = (x: unknown) => typeof x === 'string' && /^#[\da-f]{6}$/i.test(x) ? x : ''
export const isTile = (id: string): id is Tile => tiles.some(t => t === id)

export function sizeFor(id: Tile, width: number, height: number) {
  if (id === 'photo') {
    const side = clamp(width, 112, 432)
    return { width: side, height: side }
  }
  return {
    width: clamp(width, id === 'clock' ? 164 : 224, 760),
    height: clamp(height, id === 'clock' ? 112 : 216, 432),
  }
}

export function resize(id: Tile, start: Size, edge: string, dx: number, dy: number) {
  const x = edge.includes('w') ? -dx : edge.includes('e') ? dx : 0
  const y = edge.includes('n') ? -dy : edge.includes('s') ? dy : 0
  const change = id === 'photo' && Math.abs(y) > Math.abs(x) ? y : x
  return sizeFor(id, start.width + change, start.height + y)
}

export function zoneName(zone: string) {
  if (/^UTC[+-]\d{2}:(00|15|30|45)$/.test(zone)) {
    const value = Number(zone.slice(4, 6)) * 60 + Number(zone.slice(-2))
    if (value <= (zone[3] === '-' ? 720 : 840)) return zone
  }
  if (zone !== 'UTC' && /^[A-Za-z_]+\/[A-Za-z0-9_+./-]{1,60}$/.test(zone)) {
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); return zone } catch { /* use UTC */ }
  }
  return 'UTC'
}

export function optionsFor(id: Tile, raw: Partial<Options> = {}): Options {
  const number = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? v : fallback
  return {
    ...sizeFor(id, number(raw.width, id === 'clock' ? 340 : 248), number(raw.height, 248)),
    zone: zoneName(typeof raw.zone === 'string' ? raw.zone : 'UTC'),
    face: raw.face && faces.includes(raw.face) ? raw.face : 'Nyx',
    opacity: clamp(number(raw.opacity, 65), 15, 95),
    date: raw.date !== false, ink: hex(raw.ink), background: id === 'clock' ? '' : hex(raw.background),
    weight: clamp(number(raw.weight, 600), 300, 900),
    image: id === 'photo' && typeof raw.image === 'string' && raw.image.length <= 1_600_000
      && /^data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(raw.image) ? raw.image : '',
    radius: clamp(number(raw.radius, 14), 0, 50), focus: clamp(number(raw.focus, 50), 0, 100),
  }
}

// Reuse ICU formatters across ticks and clocks, without retaining every zone explored in the editor.
const formatters = new Map<string, Intl.DateTimeFormat>()

// Always specify the time zone, even when the device uses another one.
export function clockParts(now: number, zone: string) {
  const date = new Date(now)
  const fixed = zone.startsWith('UTC')
  if (fixed && zone !== 'UTC') {
    const minutes = Number(zone.slice(4, 6)) * 60 + Number(zone.slice(-2))
    date.setUTCMinutes(date.getUTCMinutes() + (zone[3] === '-' ? -minutes : minutes))
  }
  const timeZone = fixed ? 'UTC' : zone
  let format = formatters.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
    })
    if (formatters.size >= 8) formatters.delete(formatters.keys().next().value!)
    formatters.set(timeZone, format)
  }
  const parts = format.formatToParts(date)
  const get = (key: string) => Number(parts.find(p => p.type === key)?.value)
  return { hour: get('hour') % 24, minute: get('minute'), date: new Date(Date.UTC(get('year'), get('month') - 1, get('day'))) }
}

export function monthGrid(date: Date) {
  const year = date.getUTCFullYear(), month = date.getUTCMonth()
  const offset = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return { offset, length }
}
