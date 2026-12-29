import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { t } from '../i18n'
import type { Row } from './HomeWidgets'

export type Point = { x:number, y:number, layer:number }
export const rowKey = (row: Row) => row.key || row.id
export function position(raw: unknown): Point | undefined {
  const p = raw as Point
  if (!p || ![p.x,p.y,p.layer].every(Number.isFinite)) return
  return {x:Math.max(0, Math.round(p.x)), y:Math.min(12000,Math.max(0,Math.round(p.y))), layer:Math.min(999,Math.max(1,Math.floor(p.layer)))}
}
export function place(rows: Row[], key: string, x: number, y: number) {
  const layers = rows.filter(r => r.point && rowKey(r) !== key).sort((a,b) => a.point!.layer-b.point!.layer)
  return rows.map(row => {
    if (rowKey(row) === key) return {...row, point:position({x,y,layer:layers.length+1})}
    if (!row.point) return row
    return {...row,point:{...row.point,layer:layers.indexOf(row)+1}}
  })
}

// Keep each original flow slot. This prevents the other widgets jumping when one is picked up.
function draw(node: HTMLElement, p?: Point) {
  node.style.transform = p ? 'translate(' + (Math.min(p.x,Math.max(0,node.parentElement!.clientWidth-node.offsetWidth))-node.offsetLeft) +
    'px,' + (p.y-node.offsetTop) + 'px)' : ''
  node.style.zIndex = p ? String(2+p.layer) : ''
}

type Drag = {node:HTMLElement, id:number, key:string, dx:number, dy:number, last?:Point}
export function WidgetBoard({rows, save, children}: {rows: Row[], save:(rows:Row[])=>void, children:ReactNode}) {
  const board = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  useLayoutEffect(() => {
    const grid = board.current!
    const placed = new Map(rows.map(row => [rowKey(row),row.point]))
    const refresh = () => {
      for (const child of grid.children) {
        const node = child as HTMLElement
        if (node !== drag.current?.node && node.dataset.widget) draw(node, placed.get(node.dataset.widget))
      }
    }
    refresh()
    if (!rows.some(row => row.point)) return
    const observer = new ResizeObserver(refresh)
    observer.observe(grid)
    for (const node of grid.children) observer.observe(node)
    return () => observer.disconnect()
  }, [rows])

  function start(e: PointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0 || !e.isPrimary) return
    const target = e.target as HTMLElement
    if (!target.closest('.tile-face,.widget-grab') || target.closest('.tile-face button')) return
    const node = target.closest<HTMLElement>('[data-widget]')
    if (!node?.dataset.widget) return
    const rect=node.getBoundingClientRect()
    drag.current={node,id:e.pointerId,key:node.dataset.widget,dx:e.clientX-rect.left,dy:e.clientY-rect.top}
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d=drag.current
    if (!d || d.id!==e.pointerId) return
    const grid=e.currentTarget, box=grid.getBoundingClientRect()
    const workspace=grid.closest('.workspace')
    if (workspace) {
      const area=workspace.getBoundingClientRect()
      if (e.clientY>area.bottom-36) workspace.scrollTop+=14
      else if (e.clientY<area.top+36) workspace.scrollTop-=14
    }
    const x=Math.max(0,Math.min(box.width-d.node.offsetWidth,e.clientX-box.left-d.dx))
    const y=Math.max(0,Math.min(12000,box.height+360-d.node.offsetHeight,e.clientY-box.top-d.dy))
    d.last={x:Math.round(x),y:Math.round(y),layer:1000}
    d.node.classList.add('is-moving')
    draw(d.node,d.last)
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d=drag.current
    if (!d || d.id!==e.pointerId) return
    drag.current=null
    d.node.classList.remove('is-moving')
    draw(d.node,rows.find(r=>rowKey(r)===d.key)?.point)
    if(e.type==='pointerup' && d.last) save(place(rows,d.key,d.last.x,d.last.y))
  }
  return <div ref={board} className="widget-grid" onPointerDown={start} onPointerMove={move}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>{children}</div>
}

export function Grab({label}: {label:string}) {
  return <span className="widget-grab" title={t('Переместить') + ' · ' + label}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      {[3,8,13].map(y=><g key={y}><circle cx="5" cy={y} r="1.5"/><circle cx="11" cy={y} r="1.5"/></g>)}
    </svg>
  </span>
}
