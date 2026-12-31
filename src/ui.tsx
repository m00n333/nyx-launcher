import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { activeInstalls, cancelInstall, MODRINTH_PAGE_SIZE, onEvent, type Account, type InstallJobProgress } from './api'
import { IconChevronLeft, IconChevronRight, IconX } from './icons'
import { useAccountFace } from './skinFace'
import { EmptyBlocks } from './voxel'
import { t } from './i18n'

// --------------------------------------------------------------- toasts

type ToastKind = 'info' | 'error' | 'success'
export interface ToastItem {
  id: number
  text: string
  kind: ToastKind
}

let nextToastId = 1
let toasts: ToastItem[] = []
const toastListeners = new Set<(items: ToastItem[]) => void>()

function emitToasts() {
  for (const l of toastListeners) l([...toasts])
}

export function toast(text: string, kind: ToastKind = 'info') {
  if (kind === 'error') window.dispatchEvent(new Event('nyx-error'))
  const item = { id: nextToastId++, text, kind }
  toasts = [...toasts, item]
  emitToasts()
  window.setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== item.id)
    emitToasts()
  }, kind === 'error' ? 7000 : 4000)
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>(toasts)
  useEffect(() => {
    toastListeners.add(setItems)
    return () => {
      toastListeners.delete(setItems)
    }
  }, [])
  return (
    <div className="toasts">
      {items.map((t) => (
        <div
          key={t.id}
          className={`toast toast-${t.kind}`}
          role="status"
          onClick={() => {
            toasts = toasts.filter((x) => x.id !== t.id)
            emitToasts()
          }}
        >
          {t.text}
        </div>
      ))}
    </div>
  )
}

// --------------------------------------------------------------- layout

const PAGE_META: Record<string, { num: string; group: string }> = {
  'Сборки': { num: '01', group: 'Игра' },
  'Контент': { num: '02', group: 'Игра' },
  'Модпаки': { num: '03', group: 'Игра' },
  'Скины': { num: '04', group: 'Библиотека' },
  'Миры': { num: '05', group: 'Библиотека' },
  'Серверы': { num: '06', group: 'Библиотека' },
  'Аккаунты': { num: '07', group: 'Лаунчер' },
  'Настройки': { num: '08', group: 'Лаунчер' },
}
const PAGE_KEYS = Object.keys(PAGE_META)

function pageEyebrow(title: string): string {
  const key = PAGE_KEYS.find((k) => k === title || t(k) === title)
  if (!key) return 'Nyx Launcher'
  const meta = PAGE_META[key]
  return `${meta.num} · ${t(meta.group)}`
}

export function PageHead({
  title,
  subtitle,
  children,
  eyebrow,
}: {
  title: string
  subtitle?: ReactNode
  children?: ReactNode
  eyebrow?: string
}) {
  return (
    <header className="screen-head">
      <div className="screen-head-text">
        <div className="screen-eyebrow mono">
          <span className="screen-eyebrow-mark" aria-hidden="true" />
          {eyebrow ?? pageEyebrow(title)}
        </div>
        <h1>{title}</h1>
        {subtitle && <p className="screen-sub">{subtitle}</p>}
      </div>
      {children && <div className="screen-actions">{children}</div>}
    </header>
  )
}

export function CatalogResults({
  offset, total, loading, onOffset, children,
}: {
  offset: number
  total: number
  loading: boolean
  onOffset: (offset: number) => void
  children: ReactNode
}) {
  const [view, setView] = useState(() => {
    const saved = localStorage.getItem('adequate.catalogView')
    return saved === 'compact' || saved === 'tiles' ? saved : 'standard'
  })
  const page = Math.floor(offset / MODRINTH_PAGE_SIZE) + 1
  const pages = Math.max(page, Math.ceil(total / MODRINTH_PAGE_SIZE) || 1)
  const label = 'Страница {page} из {total}'
  const [before, after] = t(label, { total: pages }).split('{page}')

  const goTo = (target: number) => {
    if (loading || !Number.isInteger(target) || target < 1 || target > pages || target === page) return
    onOffset((target - 1) * MODRINTH_PAGE_SIZE)
  }

  return (
    <div className="modrinth-results">
      <div className="catalog-tools">
        <div className="pager">
          <span className="sr-only" role="status">{t(label, { page, total: pages })}</span>
          <button type="button" className="btn btn-sm btn-icon" disabled={loading || page === 1}
            aria-label={t('Назад')} onClick={() => goTo(page - 1)}>
            <IconChevronLeft size={16} />
          </button>
          <label className="pager-label">
            {before}
            <input
              key={page}
              className="input pager-number"
              inputMode="numeric"
              enterKeyHint="go"
              defaultValue={page}
              size={Math.max(3, String(pages).length)}
              disabled={loading}
              aria-label={t(label, { page, total: pages })}
              title={t('Введите номер страницы и нажмите Enter')}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => { e.currentTarget.value = String(page) }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.blur()
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                const value = e.currentTarget.value.trim()
                if (/^\d+$/.test(value)) goTo(Number(value))
                e.currentTarget.value = String(page)
                e.currentTarget.select()
              }}
            />
            {after}
          </label>
          <button type="button" className="btn btn-sm btn-icon" disabled={loading || page >= pages}
            aria-label={t('Вперёд')} onClick={() => goTo(page + 1)}>
            <IconChevronRight size={16} />
          </button>
        </div>
        <div className="catalog-views" role="group" aria-label={t('Вид каталога')}>
          {([
            ['standard', t('Стандартный'), 'M4 6h3v3H4z M11 7.5h9 M4 15h3v3H4z M11 16.5h9'],
            ['compact', t('Компактный'), 'M4 5h16 M4 10h16 M4 15h16 M4 20h16'],
            ['tiles', t('Плитка'), 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z'],
          ] as const).map(([id, name, path]) => (
            <button key={id} type="button" aria-label={name} title={name} aria-pressed={view === id}
              onClick={() => { setView(id); localStorage.setItem('adequate.catalogView', id) }}>
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
            </button>
          ))}
        </div>
      </div>
      <div className="modrinth-list" key={offset} data-view={view} aria-busy={loading}>
        {children}
      </div>
    </div>
  )
}

export function Modal({ title, onClose, children, wide, footer }: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  footer?: ReactNode
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} title={t('Закрыть')} aria-label={t('Закрыть')}>
            <IconX size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

// --------------------------------------------------------------- avatar

const AVATAR_COLORS = ['#7cb35c', '#c9a86a', '#6fa8a3', '#b5765f', '#9aa77a', '#d4c37a', '#8f9fc0', '#b08a6f']

function hash32(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Deterministic 8×8 pixel avatar derived from the account nick. */
export function PixelAvatar({ nick, size = 32, className = '' }: { nick: string; size?: number; className?: string }) {
  const { cells, color } = useMemo(() => {
    const seed = hash32((nick || 'player').toLowerCase())
    const color = AVATAR_COLORS[seed % AVATAR_COLORS.length]
    let state = seed || 1
    const next = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state >>> 24
    }
    const cells: ReactNode[] = []
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 4; x++) {
        if (next() >= 108) continue
        cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)
        if (x !== 7 - x) cells.push(<rect key={`${7 - x}-${y}`} x={7 - x} y={y} width="1" height="1" />)
      }
    }
    return { cells, color }
  }, [nick])

  return (
    <svg
      className={`avatar ${className}`}
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width="8" height="8" fill="#1c221c" />
      <g fill={color}>{cells}</g>
    </svg>
  )
}

/** Account avatar: the equipped skin's face, falling back to the pixel identicon. */
export function AccountAvatar({
  account,
  size = 32,
  className = '',
}: {
  account: Pick<Account, 'id' | 'nick' | 'kind'>
  size?: number
  className?: string
}) {
  const face = useAccountFace(account)
  if (face) {
    return (
      <img
        className={`avatar avatar-face ${className}`}
        src={face}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
    )
  }
  return <PixelAvatar nick={account.nick} size={size} className={className} />
}

// --------------------------------------------------------------- install jobs

export function useInstallJobs() {
  const [jobs, setJobs] = useState<Record<string, InstallJobProgress>>({})
  useEffect(() => {
    let alive = true
    // Keep at most one progress update per job per frame. Starts and finishes
    // are immediate even in a hidden webview where animation frames can pause.
    let initial: Set<string> | null = new Set()
    const active = new Set<string>()
    const pending = new Map<string, InstallJobProgress>()
    let frame = 0
    const flush = () => {
      frame = 0
      if (!pending.size) return
      const changes = Object.fromEntries(pending)
      pending.clear()
      setJobs(prev => ({ ...prev, ...changes }))
    }
    activeInstalls()
      .then(list => {
        if (!alive) return
        const fresh = list.filter(j => !initial?.has(j.key))
        if (!fresh.length) return
        for (const j of fresh) active.add(j.key)
        setJobs(prev => ({ ...prev, ...Object.fromEntries(fresh.map(j => [j.key, j])) }))
      })
      .catch(() => {})
      .finally(() => { initial = null })
    let unlisten: (() => void) | null = null
    onEvent<InstallJobProgress>('install-progress', (p) => {
      if (!alive) return
      initial?.add(p.key)
      if (p.done) {
        pending.delete(p.key)
        active.delete(p.key)
        setJobs(prev => {
          if (!Object.prototype.hasOwnProperty.call(prev, p.key)) return prev
          const copy = { ...prev }
          delete copy[p.key]
          return copy
        })
        if (p.error) toast(p.error, 'error')
      } else if (!active.has(p.key)) {
        active.add(p.key)
        setJobs(prev => ({ ...prev, [p.key]: p }))
      } else {
        pending.set(p.key, p)
        if (!frame) frame = requestAnimationFrame(flush)
      }
    }).then((u) => {
      if (!alive) {
        u?.()
      } else {
        unlisten = u ?? null
      }
    })
    return () => {
      alive = false
      if (frame) cancelAnimationFrame(frame)
      unlisten?.()
    }
  }, [])
  return jobs
}

export function ProgressBar({ percent, large = false }: { percent: number; large?: boolean }) {
  const height = large ? 10 : 6
  const value = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0
  return (
    <svg className="bar" height={height} aria-hidden="true">
      <rect width="100%" height={height} rx={height / 2} />
      <rect className="bar-fill" width={`${value}%`} height={height} rx={height / 2} />
    </svg>
  )
}

export function InstallJobsBar({ jobs }: { jobs: Record<string, InstallJobProgress> }) {
  const list = Object.values(jobs)
  if (!list.length) return null
  return (
    <div className="jobs" role="region" aria-label={t('Установка контента')}>
      {list.map((j) => (
        <div className="job" key={j.key}>
          <div className="job-top">
            <span className="job-title" title={j.title}>{j.title || j.key}</span>
            <span className="job-pct mono">
              {Math.round(j.pct)}%{j.eta ? ` · ~${Math.ceil(j.eta)} ${t('с')}` : ''}
            </span>
            <button
              className="btn btn-ghost btn-sm job-cancel"
              title={t('Отменить установку')}
              onClick={() => cancelInstall(j.key).catch(() => {})}
            >
              {t('Отмена')}
            </button>
          </div>
          <ProgressBar percent={j.pct} />
          <div className="job-msg">{j.msg}</div>
        </div>
      ))}
    </div>
  )
}

export function ErrorBox({ text }: { text: string }) {
  if (!text) return null
  return <div className="error-box">{text}</div>
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <EmptyBlocks />
      <span>{text}</span>
      {action}
    </div>
  )
}

export function Spinner() {
  return (
    <svg className="spinner" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
