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
  if (rows.some(r => rowKey(r) === key && r.locked)) return rows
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

// Coordinates are relative to the board. Measure the other widgets only once per gesture.
export function snapAxis(value:number, size:number, limit:number, marks:number[]) {
  let offset = Math.max(0, Math.min(limit, value))
  let guide: number | undefined
  let distance = 6.01
  for (const mark of marks) {
    for (let edge=0; edge<=2; edge++) {
      const target = mark - size * edge / 2
      const delta = Math.abs(target - value)
      if (target >= 0 && target <= limit && delta < distance) {
        distance = delta
        offset = target
        guide = mark
      }
    }
  }
  return {offset:Math.round(offset), guide}
}

type Drag = {
  node:HTMLElement, id:number, key:string, dx:number, dy:number,
  width:number, height:number, left:number, top:number, xs:number[], ys:number[],
  workspace:HTMLElement | null, frame?:number, last?:Point,
  clientX:number, clientY:number, free:boolean
}
export function WidgetBoard({rows, save, children}: {rows: Row[], save:(rows:Row[])=>void, children:ReactNode}) {
  const board = useRef<HTMLDivElement>(null)
  const vertical = useRef<HTMLElement>(null)
  const horizontal = useRef<HTMLElement>(null)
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
    for (const node of grid.children) if (node.hasAttribute("data-widget")) observer.observe(node)
    return () => observer.disconnect()
  }, [rows])

  function start(e: PointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0 || !e.isPrimary) return
    const target = e.target as HTMLElement
    if (!target.closest('.tile-face,.widget-grab') || target.closest('.tile-face button')) return
    const node = target.closest<HTMLElement>('[data-widget]')
    if (!node?.dataset.widget || node.dataset.locked) return
    const box=e.currentTarget.getBoundingClientRect()
    const rect=node.getBoundingClientRect()
    const xs=[0,box.width/2,box.width], ys=[0,box.height/2,box.height]
    for (const peer of e.currentTarget.children) {
      if (peer===node || !peer.hasAttribute('data-widget')) continue
      const r=peer.getBoundingClientRect(), x=r.left-box.left, y=r.top-box.top
      xs.push(x,x+r.width/2,x+r.width)
      ys.push(y,y+r.height/2,y+r.height)
    }
    drag.current={node,id:e.pointerId,key:node.dataset.widget,dx:e.clientX-rect.left,dy:e.clientY-rect.top,
      width:rect.width,height:rect.height,left:node.offsetLeft,top:node.offsetTop,xs,ys,
      workspace:node.closest('.workspace'),clientX:e.clientX,clientY:e.clientY,free:e.shiftKey}
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  function paint(d:Drag) {
    d.frame=undefined
    const grid=board.current
    if (!grid || drag.current!==d) return
    const box=grid.getBoundingClientRect()
    const area=d.workspace?.getBoundingClientRect()
    const x=snapAxis(d.clientX-box.left-d.dx,d.width,box.width-d.width,d.free?[]:d.xs)
    const y=snapAxis(d.clientY-box.top-d.dy,d.height,Math.min(12000,box.height+360-d.height),d.free?[]:d.ys)
    if (area && d.workspace) {
      if (d.clientY>area.bottom-36) d.workspace.scrollTop+=14
      else if (d.clientY<area.top+36) d.workspace.scrollTop-=14
    }
    d.last={x:x.offset,y:y.offset,layer:1000}
    d.node.classList.add('is-moving')
    d.node.style.zIndex='1002'
    d.node.style.transform='translate('+(x.offset-d.left)+'px,'+(y.offset-d.top)+'px)'
    const v=vertical.current!, h=horizontal.current!
    v.hidden=x.guide===undefined
    h.hidden=y.guide===undefined
    if (x.guide!==undefined) {
      v.style.left=x.guide+'px'
      v.style.height=Math.max(box.height,y.offset+d.height)+'px'
    }
    if (y.guide!==undefined) h.style.top=y.guide+'px'
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d=drag.current
    if (!d || d.id!==e.pointerId) return
    d.clientX=e.clientX
    d.clientY=e.clientY
    d.free=e.shiftKey
    if (d.frame===undefined) d.frame=requestAnimationFrame(()=>paint(d))
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d=drag.current
    if (!d || d.id!==e.pointerId) return
    if (d.frame!==undefined) {
      cancelAnimationFrame(d.frame)
      if (e.type==='pointerup') paint(d)
    }
    vertical.current!.hidden=horizontal.current!.hidden=true
    drag.current=null
    d.node.classList.remove('is-moving')
    draw(d.node,rows.find(r=>rowKey(r)===d.key)?.point)
    if(e.type==='pointerup' && d.last) save(place(rows,d.key,d.last.x,d.last.y))
  }
  return <div ref={board} className="widget-grid" onPointerDown={start} onPointerMove={move}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    {children}
    <i hidden aria-hidden="true" ref={vertical} className="widget-guide widget-guide-x"/>
    <i hidden aria-hidden="true" ref={horizontal} className="widget-guide widget-guide-y"/>
  </div>
}

export function Grab({label}: {label:string}) {
  return <span className="widget-grab" title={t('Переместить') + ' · ' + label}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      {[3,8,13].map(y=><g key={y}><circle cx="5" cy={y} r="1.5"/><circle cx="11" cy={y} r="1.5"/></g>)}
    </svg>
  </span>
}
