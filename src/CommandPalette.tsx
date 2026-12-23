import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconSearch } from './icons'
import { t } from './i18n'

export interface PaletteItem {
  id: string
  group: string
  label: string
  hint?: string
  keywords?: string
  icon: ReactNode
  run: () => void
}

interface Props {
  open: boolean
  items: PaletteItem[]
  onClose: () => void
}

export function CommandPalette({ open, items, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    const words = q.split(/\s+/)
    return items.filter((item) => {
      const hay = `${item.label} ${item.group} ${item.hint || ''} ${item.keywords || ''}`.toLowerCase()
      return words.every((w) => hay.includes(w))
    })
  }, [items, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const t = window.setTimeout(() => inputRef.current?.focus(), 20)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>('.palette-item.active')
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  if (!open) return null

  const execute = (item: PaletteItem | undefined) => {
    if (!item) return
    onClose()
    item.run()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (filtered.length) setActive((i) => (i + 1) % filtered.length)
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (filtered.length) setActive((i) => (i - 1 + filtered.length) % filtered.length)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      execute(filtered[Math.min(active, filtered.length - 1)])
    }
  }

  const activeId = filtered.length ? `palette-opt-${filtered[Math.min(active, filtered.length - 1)].id}` : undefined

  return (
    <div
      className="palette-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label={t('Поиск и команды')}>
        <div className="palette-input-row">
          <span className="palette-search-icon" aria-hidden="true">
            <IconSearch size={17} />
          </span>
          <input
            ref={inputRef}
            className="palette-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('Перейти к разделу или сборке…')}
            aria-label={t('Поиск по разделам и сборкам')}
            aria-controls="palette-list"
            aria-activedescendant={activeId}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="palette-kbd">Esc</kbd>
        </div>
        <div className="palette-list" id="palette-list" role="listbox" ref={listRef} aria-label={t('Команды')}>
          {filtered.map((item, i) => (
            <button
              key={item.id}
              id={`palette-opt-${item.id}`}
              type="button"
              role="option"
              aria-selected={i === active}
              className={`palette-item${i === active ? ' active' : ''}`}
              onMouseMove={() => {
                if (i !== active) setActive(i)
              }}
              onClick={() => execute(item)}
            >
              <span className="palette-item-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="palette-item-text">
                <span className="palette-item-label">{item.label}</span>
                {item.hint && <span className="palette-item-hint">{item.hint}</span>}
              </span>
              <span className="palette-item-group">{item.group}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="palette-empty">
              <span className="palette-empty-title">{t('Ничего не найдено')}</span>
              <span className="palette-empty-sub">{t('Попробуй «сборки», «миры», «настройки» или название сборки')}</span>
            </div>
          )}
        </div>
        <div className="palette-foot" aria-hidden="true">
          <span className="palette-foot-item">
            <kbd className="palette-kbd">↑</kbd>
            <kbd className="palette-kbd">↓</kbd>
            {t('выбрать')}
          </span>
          <span className="palette-foot-item">
            <kbd className="palette-kbd">Enter</kbd>
            {t('открыть')}
          </span>
          <span className="palette-foot-item palette-foot-end">
            <kbd className="palette-kbd">Ctrl</kbd>
            <kbd className="palette-kbd">K</kbd>
            {t('вызов')}
          </span>
        </div>
      </div>
    </div>
  )
}
