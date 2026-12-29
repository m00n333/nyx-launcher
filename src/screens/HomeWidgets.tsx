import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import type { AppCtx } from '../App'
import { getPlaytime, listContent, listServers } from '../api'
import { t } from '../i18n'
import { IconSettings } from '../icons'
import { Spinner, toast } from '../ui'
import { isTile, optionsFor, tiles, type Options, type Tile } from './widgetModel'

const Studio = lazy(() => import('./WidgetStudio'))
const PersonalTile = lazy(() => import('./PersonalTile'))

const ids = [...tiles, 'play', 'shelf', 'time', 'mods', 'servers', 'links'] as const
type Widget = typeof ids[number]
export type Row = { id: Widget, visible: boolean, wide: boolean, options?: Options }
const storage = 'adequate.home.v1'
export const full = (id: Widget) => id === 'play' || id === 'shelf'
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
  // Existing layouts keep their order. New widgets appear above the saved rows when enabled.
  if (Array.isArray(raw) && !raw.some(item => isTile(item?.id))) {
    result.sort((a, b) => Number(isTile(b.id)) - Number(isTile(a.id)))
  }
  return result.map(row => {
    if (!isTile(row.id)) return row
    const saved = Array.isArray(raw) && raw.find(item => item?.id === row.id)
    return { ...row, options: optionsFor(row.id, saved?.options || {}) }
  })
}
function load() {
  try { return normalizeHome(JSON.parse(localStorage.getItem(storage) || 'null')) }
  catch { return normalizeHome(null) }
}

export function useHome() {
  const [rows, setRows] = useState(load)
  const [editing, setEditing] = useState<Tile | null>(null)
  function save(draft: Row[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(draft))
      setRows(draft)
      setEditing(null)
    } catch { toast(t('Не удалось сохранить настройки'), 'error') }
  }
  const labels = { play: t('Активная сборка'), shelf: t('Все сборки'), time: t('Время в игре'),
    mods: t('Моды'), servers: t('Серверы'), links: t('Быстрый доступ'),
    clock: t('Часы'), photo: t('Фото'), calendar: t('Календарь') }
  const button = <button className="btn" onClick={() => setEditing('clock')}><IconSettings size={16}/>{t('Виджеты')}</button>
  const dialog = editing && <Suspense fallback={<Spinner />}>
    <Studio rows={rows} initial={editing} labels={labels} save={save} close={() => setEditing(null)} />
  </Suspense>
  function render(ctx: AppCtx, name: string, play: ReactNode, shelf: ReactNode, compact: ReactNode) {
    return <div className="widget-grid">
      {!rows.some(r => r.id === 'play' && r.visible) && <div className="widget-compact">{compact}</div>}
      {rows.filter(r => r.visible).map(({ id, wide, options }) => isTile(id) ?
        <Suspense key={id} fallback={<Spinner />}>
          <PersonalTile id={id} options={options!} edit={() => setEditing(id)}
            change={next => save(rows.map(row => row.id === id ? {...row, options: next} : row))} />
        </Suspense> : <div key={id} className={wide ? 'widget-wide' : 'widget-half'}>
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
