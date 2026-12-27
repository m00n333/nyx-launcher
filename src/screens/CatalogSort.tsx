import { useId, useRef, useState } from 'react'
import { t } from '../i18n'
import { IconCheck, IconChevronRight } from '../icons'
import type { Source } from './CatalogSwitch'

export function CatalogSort({ source, value, change }: {
  source: Source
  value: string
  change: (value: string) => void
}) {
  const id = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const options = [
    ['relevance', t('По релевантности')],
    ['downloads', t('По скачиваниям')],
    ['follows', t('По подписчикам')],
    ['newest', t('Новые')],
    ['updated', t('Обновлённые')],
  ].filter(([key]) => key !== 'follows' || source === 'Modrinth')
  const label = options.find(([key]) => key === value)?.[1]
  function close() {
    setOpen(false)
    toggle.current?.focus()
  }

  return (
    <div className="catalog-sort" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
    }} onKeyDown={e => {
      if (open && e.key === 'Escape') { e.stopPropagation(); close(); return }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      if (!open) { setOpen(true); return }
      const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'))
      const index = items.indexOf(e.target as HTMLButtonElement)
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
        : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[next]?.focus()
    }}>
      <button type="button" className="input version-toggle" ref={toggle}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={t('Сортировка') + ', ' + label} onMouseDown={e => e.preventDefault()}
        onClick={() => open ? close() : setOpen(true)}>
        <span>{label}</span><IconChevronRight size={16} />
      </button>
      {open && <div className="catalog-sort-menu" id={id} role="menu" aria-label={t('Сортировка')}>
        {options.map(([key, title]) => (
          <button type="button" key={key} role="menuitemradio" aria-checked={key === value}
            tabIndex={-1} autoFocus={key === value} onMouseDown={e => e.preventDefault()}
            onClick={() => { close(); change(key) }}>
            {title}{key === value && <IconCheck size={16} />}
          </button>
        ))}
      </div>}
    </div>
  )
}
