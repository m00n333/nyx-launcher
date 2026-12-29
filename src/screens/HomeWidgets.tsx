import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import type { AppCtx } from '../App'
import { getPlaytime, enabledModCount, listServers } from '../api'
import { t } from '../i18n'
import { IconSettings } from '../icons'
import { Spinner, toast } from '../ui'
import { WidgetBoard, Grab, rowKey, position, place, type Point } from './WidgetBoard'
import { isTile, optionsFor, tiles, type Options } from './widgetModel'

const Studio = lazy(() => import('./WidgetStudio'))
const PersonalTile = lazy(() => import('./PersonalTile'))

const ids = [...tiles, 'play', 'shelf', 'time', 'mods', 'servers', 'links'] as const
type Widget = typeof ids[number]
export type Row = { id: Widget, key?: string, point?: Point, locked?: boolean, visible: boolean, wide: boolean, options?: Options }
const storage = 'adequate.home.v1'
export const full = (id: Widget) => id === 'play' || id === 'shelf'
export function normalizeHome(raw: unknown): Row[] {
  const result: Row[] = []
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!ids.includes(item?.id)) continue
      const extra = (item.id === 'photo' || item.id === 'clock') && typeof item.key === 'string'
        && new RegExp('^' + item.id + '-[1-9][0-9]{0,5}$').test(item.key)
      const key = extra ? item.key : item.id
      if (result.some(row => rowKey(row) === key)) continue
      const row: Row = {id:item.id, visible:item.visible === true, wide:full(item.id) || item.wide === true}
      if (item.locked === true) row.locked = true
      if (extra) row.key = key
      if (isTile(item.id)) row.options = optionsFor(item.id, item.options || {})
      if (item.point) row.point = position(item.point)
      result.push(row)
    }
  }
  for (const id of ids) {
    if (!result.some(row => rowKey(row) === id)) result.push({ id, visible: full(id), wide: full(id) || id === 'links',
      ...(isTile(id) ? {options:optionsFor(id)} : {}) })
  }
  // Existing layouts keep their order. New widgets appear above the saved rows when enabled.
  if (Array.isArray(raw) && !raw.some(item => isTile(item?.id))) {
    result.sort((a, b) => Number(isTile(b.id)) - Number(isTile(a.id)))
  }
  return result
}
function load() {
  try { return normalizeHome(JSON.parse(localStorage.getItem(storage) || 'null')) }
  catch { return normalizeHome(null) }
}

export function useHome() {
  const [rows, setRows] = useState(load)
  const [arranging, setArranging] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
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
  const button = <>
    <button className={'btn btn-icon layout-toggle' + (arranging ? ' btn-primary' : '')}
      title={t('Раскладка')} aria-label={t('Раскладка')} aria-pressed={arranging}
      onClick={() => setArranging(value => !value)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={arranging ? 'M4 12l5 5L20 6' : 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3'}/>
      </svg>
    </button>
    <button className="btn" onClick={() => setEditing('clock')}><IconSettings size={16}/>{t('Виджеты')}</button>
  </>
  const dialog = editing && <Suspense fallback={<Spinner />}>
    <Studio rows={rows} initial={editing} labels={labels} save={save} close={() => setEditing(null)} />
  </Suspense>
  function render(ctx: AppCtx, name: string, play: ReactNode, shelf: ReactNode, compact: ReactNode) {
    return <WidgetBoard rows={rows} save={save}>
      {!rows.some(r => r.id === 'play' && r.visible) && <div className="widget-compact">{compact}</div>}
      {rows.filter(r => r.visible).map(row => {
        const {id,wide,options} = row
        const key = rowKey(row)
        return isTile(id) ?
        <div key={key} className="tile-slot" data-widget={key} data-locked={row.locked || undefined}>
          <Suspense fallback={<Spinner />}>
            <PersonalTile locked={row.locked} id={id} options={options!} edit={() => setEditing(key)}
              change={(next, shift) => {
                const updated = rows.map(r => rowKey(r) === key ? {...r, options:next} : r)
                save(shift ? place(updated,key,shift.x,shift.y) : updated)
              }} />
          </Suspense>
        </div> : <div key={key} data-widget={key} data-locked={row.locked || undefined} className={wide ? 'widget-wide' : 'widget-half'}>
        {arranging && !row.locked && <Grab label={labels[id]}/>}
        {id === 'play' ? play : id === 'shelf' ? shelf : id === 'links' ?
          <div className="widget-links">
            <button className="btn" onClick={() => ctx.openContent()}>{t('Контент')}</button>
            <button className="btn" onClick={() => ctx.goto('modpacks')}>{t('Модпаки')}</button>
            <button className="btn" onClick={() => ctx.goto('worlds')}>{t('Миры')}</button>
            <button className="btn" onClick={() => ctx.goto('skins')}>{t('Скины')}</button>
          </div> :
          <Stat key={JSON.stringify([name, ctx.running.includes(name), Object.values(ctx.jobs).some(j => !j.done)])}
            id={id} label={labels[id]} name={name} ctx={ctx} />}
      </div>})}
    </WidgetBoard>
  }
  return { button, dialog, render }
}

function Stat({id, name, label, ctx}: {id: 'time' | 'mods' | 'servers', name: string, label: string, ctx: AppCtx}) {
  const [value, setValue] = useState('…')
  useEffect(() => {
    let alive = true
    const timer = window.setTimeout(() => {
      const result = id === 'mods' ? enabledModCount(name).then(String)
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
