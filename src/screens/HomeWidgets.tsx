import { useEffect, useState, type ReactNode } from 'react'
import type { AppCtx } from '../App'
import { getPlaytime, listContent, listServers } from '../api'
import { t } from '../i18n'
import { IconChevronLeft, IconChevronRight, IconSettings } from '../icons'
import { Modal, toast } from '../ui'

const ids = ['play', 'shelf', 'time', 'mods', 'servers', 'links'] as const
type Widget = typeof ids[number]
type Row = { id: Widget, visible: boolean, wide: boolean }
const storage = 'adequate.home.v1'
const full = (id: Widget) => id === 'play' || id === 'shelf'
export function normalizeHome(raw: unknown): Row[] {
  const result: Row[] = []
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!ids.includes(item?.id) || result.some(row => row.id === item.id)) continue
      result.push({ id: item.id, visible: item.visible === true, wide: full(item.id) || item.wide === true })
    }
  }
  for (const id of ids) {
    if (!result.some(row => row.id === id)) result.push({ id, visible: full(id), wide: full(id) || id === 'links' })
  }
  return result
}
function load() {
  try { return normalizeHome(JSON.parse(localStorage.getItem(storage) || 'null')) }
  catch { return normalizeHome(null) }
}

export function useHome() {
  const [rows, setRows] = useState(load)
  const [draft, setDraft] = useState<Row[] | null>(null)
  const labels = { play: t('Активная сборка'), shelf: t('Все сборки'), time: t('Время в игре'),
    mods: t('Моды'), servers: t('Серверы'), links: t('Быстрый доступ') }
  function move(i: number, step: number) {
    if (!draft) return
    const copy = draft.slice()
    copy.splice(i + step, 0, ...copy.splice(i, 1))
    setDraft(copy)
  }
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify(draft))
      setRows(normalizeHome(draft))
      setDraft(null)
    } catch { toast(t('Не удалось сохранить настройки'), 'error') }
  }
  const button = <button className="btn" onClick={() => setDraft(rows)}><IconSettings size={16}/>{t('Виджеты')}</button>
  const dialog = draft && <Modal title={t('Виджеты')} onClose={() => setDraft(null)}
    footer={<div className="form-actions">
      <button className="btn" onClick={() => setDraft(normalizeHome(null))}>{t('Сбросить')}</button>
      <button className="btn btn-primary" onClick={save}>{t('Сохранить')}</button>
    </div>}>
    {draft.map(({id, visible, wide}, i) => <div key={id} className="widget-row">
      <label><input type="checkbox" checked={visible} onChange={() => setDraft(draft.map(r => r.id === id ? {...r, visible: !visible} : r))}/>{labels[id]}</label>
      {!full(id) && <label><input type="checkbox" checked={wide} disabled={!visible} onChange={() => setDraft(draft.map(r => r.id === id ? {...r, wide: !wide} : r))}/>{t('Во всю ширину')}</label>}
      <button className="btn btn-icon" title={t('Выше')} disabled={!i} onClick={() => move(i, -1)}><IconChevronLeft size={16}/></button>
      <button className="btn btn-icon" title={t('Ниже')} disabled={i === draft.length - 1} onClick={() => move(i, 1)}><IconChevronRight size={16}/></button>
    </div>)}
  </Modal>
  function render(ctx: AppCtx, name: string, play: ReactNode, shelf: ReactNode, compact: ReactNode) {
    return <div className="widget-grid">
      {!rows.some(r => r.id === 'play' && r.visible) && <div className="widget-compact">{compact}</div>}
      {rows.filter(r => r.visible).map(({ id, wide }) => <div key={id} className={wide ? 'widget-wide' : undefined}>
        {id === 'play' ? play : id === 'shelf' ? shelf : id === 'links' ?
          <div className="widget-links">
            <button className="btn" onClick={() => ctx.openContent()}>{t('Контент')}</button>
            <button className="btn" onClick={() => ctx.goto('modpacks')}>{t('Модпаки')}</button>
            <button className="btn" onClick={() => ctx.goto('worlds')}>{t('Миры')}</button>
            <button className="btn" onClick={() => ctx.goto('skins')}>{t('Скины')}</button>
          </div> :
          <Stat key={JSON.stringify([name, ctx.running.includes(name), Object.values(ctx.jobs).some(j => !j.done)])}
            id={id} label={labels[id]} name={name} ctx={ctx} />}
      </div>)}
    </div>
  }
  return { button, dialog, render }
}

function Stat({id, name, label, ctx}: {id: 'time' | 'mods' | 'servers', name: string, label: string, ctx: AppCtx}) {
  const [value, setValue] = useState('…')
  useEffect(() => {
    let alive = true
    const timer = window.setTimeout(() => {
      const result = id === 'mods' ? listContent(name, 'mod').then(list => String(list.filter(m => m.enabled).length))
        : id === 'servers' ? listServers(name).then(list => String(list.length))
          : getPlaytime(name).then(s => Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0'))
      void result.then(v => { if (alive) setValue(v) }).catch(() => { if (alive) setValue('—') })
    }, 140)
    return () => { alive = false; clearTimeout(timer) }
  }, [name, id])
  const content = <><span>{label}</span><strong className="mono">{value}</strong></>
  return id === 'time' ? <div className="widget-stat">{content}</div>
    : <button className="widget-stat" onClick={() => id === 'mods' ? ctx.openContent('mod') : ctx.goto('servers')}>{content}</button>
}
