import { memo, useId, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { accentInk } from '../appearance'
import { getLocale, t } from '../i18n'
import { IconPencil, IconPlus } from '../icons'
import { clockParts, monthGrid, resize, type Options, type Size, type Tile } from './widgetModel'
import './personalTiles.css'

const subscribers = new Set<() => void>()
let timer = 0
function tick() {
  clearTimeout(timer)
  if (document.hidden || !subscribers.size) return
  subscribers.forEach(fn => fn())
  timer = window.setTimeout(tick, 60010 - Date.now() % 60000)
}
function subscribe(fn: () => void) {
  subscribers.add(fn)
  if (subscribers.size === 1) {
    document.addEventListener('visibilitychange', tick)
    tick()
  }
  return () => {
    subscribers.delete(fn)
    if (!subscribers.size) {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }
}
const minuteNow = () => Math.floor(Date.now() / 60000)
const pad = (n: number) => String(n).padStart(2, '0')
const petals = Array.from({length: 240}, (_, i) => {
  const angle = Math.PI * i / 120
  const r = 95 + 4 * Math.cos(angle * 12)
  return [100 + Math.sin(angle) * r, 100 - Math.cos(angle) * r].map(v => v.toFixed(1)).join(',')
}).join(' ')

function Dial({hour, minute}: {hour: number, minute: number}) {
  return <svg className="clock-dial" viewBox="0 0 200 200" aria-hidden="true">
    <polygon points={petals} fill="currentColor" opacity=".16"/>
    {Array.from({length: 12}, (_, i) => <circle key={i} cx="100" cy="21" r={i % 3 ? 2 : 4}
      transform={'rotate(' + i * 30 + ' 100 100)'} fill="currentColor"/>)}
    <g stroke="currentColor" strokeLinecap="round">
      <path d="M100 100V58" strokeWidth="14" transform={'rotate(' + (hour * 30 + minute / 2) + ' 100 100)'}/>
      <path d="M100 100V36" strokeWidth="7" transform={'rotate(' + minute * 6 + ' 100 100)'}/>
    </g>
    <circle cx="100" cy="100" r="4" fill="var(--tile-bg)"/>
  </svg>
}

function Month({date, locale}: {date: Date, locale: string}) {
  const {offset, length} = monthGrid(date)
  const day = new Intl.DateTimeFormat(locale, {weekday:'short', timeZone:'UTC'})
  return <div className="nyx-month">
    <strong>{date.toLocaleDateString(locale, {month:'long',year:'numeric', timeZone:'UTC'})}</strong>
    <div style={{gridTemplateRows:'repeat(' + (1 + Math.ceil((length + offset) / 7)) + ',1fr)'}}>
      {Array.from({length:7}, (_, i) => <small key={i}>{day.format(Date.UTC(2024, 0, 1 + i))}</small>)}
      {Array.from({length}, (_, i) => <span key={i} style={i ? undefined : {gridColumn: offset + 1}}
        aria-current={i + 1 === date.getUTCDate() ? 'date' : undefined}>{i + 1}</span>)}
    </div>
  </div>
}

const TimeTile = memo(function TimeTile({id, options, locale}: {id: Tile, options: Options, locale: string}) {
  const glassId = useId()
  const now = useSyncExternalStore(subscribe, minuteNow)
  const { hour, minute, date } = useMemo(() => clockParts(now * 60000, options.zone), [now, options.zone])
  if (id === 'calendar') return <Month date={date} locale={locale}/>
  const text = pad(hour) + ':' + pad(minute)
  const caption = options.date && date.toLocaleDateString(locale, {timeZone:'UTC', weekday:'short', day:'numeric', month:'short'})
  const face = options.face
  return <time className={'nyx-clock face-' + face.split(' ')[0]} dateTime={text} aria-label={text + ' ' + options.zone}>
    {face === 'Material You' ? <Dial hour={hour} minute={minute}/> : <>
      {face === 'Nyx' && <svg className="clock-moon" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
        <path d="M70 81A39 39 0 1 1 46 11A42 42 0 0 0 70 81Z"/>
        <path d="M67 16Q68 33 83 34Q68 35 67 52Q66 35 51 34Q66 33 67 16M87 7L89 13L95 15L89 17L87 23L85 17L79 15L85 13Z"/>
      </svg>}
      <svg className="clock-numbers" viewBox="0 0 310 96" preserveAspectRatio={face === 'Stretch' || face === 'Glass' ? 'none' : 'xMidYMid meet'} aria-hidden="true">
        {face === 'Glass' && <defs>
          <linearGradient id={glassId} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor"/>
            <stop offset=".54" stopColor="currentColor" stopOpacity=".56"/>
            <stop offset="1" stopColor="currentColor" stopOpacity=".85"/>
          </linearGradient>
        </defs>}
        <text x="155" y="85" fill={face === 'Glass' ? 'url(#' + glassId + ')' : 'currentColor'} fontWeight={options.weight} textAnchor="middle" fontSize="112">{text}</text>
      </svg>
    </>}
    {caption && <span>{caption}</span>}
  </time>
})

const edges = ['nw','n','ne','e','se','s','sw','w']
type Props = {id: Tile, locked?: boolean, options: Options, edit?: () => void, change: (next: Options, shift?: {x:number,y:number}) => void}

export default function PersonalTile({id, locked, options, change, edit}: Props) {
  const drag = useRef<{id: number, start: Size, x: number, y: number, edge: string, last: Size} | null>(null)
  const [live, setLive] = useState<Size | null>(null)
  const size = live || options
  const photo = id === 'photo'
  const start = (e: PointerEvent<HTMLButtonElement>, edge: string) => {
    if (e.button !== 0 || drag.current) return
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    const initial = {width: Math.round(box.width), height: Math.round(box.height)}
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {id:e.pointerId, start:initial, x:e.clientX, y:e.clientY, edge, last:initial}
    setLive(initial)
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const scale = edit ? 1 : 2
    const next = resize(id, d.start, d.edge, (e.clientX - d.x) * scale, (e.clientY - d.y) * scale)
    if (!photo && (d.edge === 'n' || d.edge === 's')) next.width = options.width
    if (next.width === d.last.width && next.height === d.last.height) return
    d.last = next
    setLive(next)
  }
  const end = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setLive(null)
    if (e.type !== 'pointerup' || d.start === d.last) return
    const slot = e.currentTarget.closest<HTMLElement>('[data-widget]')
    const area = slot?.parentElement?.getBoundingClientRect()
    const initial = slot?.getBoundingClientRect()
    const shift = initial && area && /[wn]/.test(d.edge) ? {
      x: initial.left - area.left + (d.edge.includes('w') ? d.start.width - d.last.width : 0),
      y: initial.top - area.top + (d.edge.includes('n') ? d.start.height - d.last.height : 0),
    } : undefined
    change({...options, ...d.last}, shift)
  }
  const d = drag.current
  const style = {
    left: edit && d?.edge.includes('w') ? d.start.width - size.width : undefined,
    top: edit && d?.edge.includes('n') ? d.start.height - size.height : undefined,
    width:size.width, height:photo ? undefined : size.height, aspectRatio:photo ? '1' : undefined,
    '--glass-alpha':options.opacity / 100,
    '--tile-bg':id === 'clock' ? 'transparent' : options.background || 'var(--surface)', '--tile-ink':options.ink || (options.background ? accentInk(options.background) : 'var(--text)'),
    '--tile-highlight':options.ink || (options.background ? accentInk(options.background) : 'var(--accent-text-strong)'),
  }
  return <div className={'nyx-tile' + (edit ? ' on-home' : ' in-studio') + (live ? ' dragging' : '')} style={style}>
    <div className="tile-face" style={{borderRadius:photo ? options.radius + '%' : undefined}}>
      {photo ? options.image ? <img alt={t('Фото')} draggable={false} src={options.image} decoding="async" loading="lazy"
        style={{objectPosition:options.focus + '% ' + options.focus + '%'}}/> :
        <button type="button" className="btn" onClick={edit} disabled={!edit}><IconPlus size={16}/>{t('Фото')}</button>
      : <TimeTile id={id} options={options} locale={getLocale()} />}
    </div>
    {edit && !locked && <button className="btn btn-sm btn-icon tile-edit" title={t('Настройки')} onClick={edit}><IconPencil size={16}/></button>}
    {live && <output>{size.width} × {size.height}</output>}
    {!locked && edges.map(edge => <button key={edge} type="button" className={'tile-grip grip-' + edge} aria-label={t('Размер') + ' ' + edge}
      onPointerDown={e => start(e, edge)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onKeyDown={e => {
        if (!['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.key)) return
        e.preventDefault()
        const dx = e.key === 'ArrowLeft' ? -8 : e.key === 'ArrowRight' ? 8 : 0
        const dy = e.key === 'ArrowUp' ? -8 : e.key === 'ArrowDown' ? 8 : 0
        change({...options, ...resize(id, options, edge, dx, dy)})
      }}/>)}
  </div>
}
