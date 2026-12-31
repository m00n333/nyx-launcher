import { memo, useEffect, useRef, useState, type PointerEvent } from 'react'
import { onEvent, type InstallJobProgress } from '../api'
import { companionPref, setCompanionPref, useCompanionPref } from '../companion'
import { t } from '../i18n'
import idle from '../assets/nyx-idle.webp'
import wish from '../assets/nyx-wish.webp'
import './companion.css'

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n))
function read(key: string, fallback: number) {
  const value = Number(companionPref(key) ?? fallback)
  return Number.isFinite(value) ? value : fallback
}
function layout() {
  const size = 88 + clamp(read('size', 158) - 88, 192)
  return { size, x: clamp(read('x', .95), 1), y: clamp(read('y', .77), 1) }
}
export default memo(function Companion({ downloading, error, launched }: {
  downloading: boolean, error: boolean, launched: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, move] = useState(layout)
  const [sleep, setSleep] = useState(false)
  const [failed, setFailed] = useState(false)
  const color = useCompanionPref('color')
  const drag = useRef<{ id: number, x: number, y: number, resize: boolean, start: typeof box } | null>(null)
  useEffect(() => {
    let timer = 0
    const fail = () => {
      setFailed(true)
      clearTimeout(timer)
      timer = window.setTimeout(() => setFailed(false), 5000)
    }
    window.addEventListener('nyx-error', fail)
    const unsub = onEvent<InstallJobProgress>('install-progress', p => {
      if (p.done && !p.error && /^(mr|cf)-mod:/.test(p.key)) setCompanionPref('download', '1')
    })
    return () => {
      window.removeEventListener('nyx-error', fail)
      clearTimeout(timer)
      void unsub.then(fn => fn?.())
    }
  }, [])
  useEffect(() => {
    let frame = 0, timeout = 0, x = 0, y = 0
    let asleep = false
    const wake = () => {
      if (asleep) { asleep = false; setSleep(false) }
      clearTimeout(timeout)
      timeout = window.setTimeout(() => { asleep = true; setSleep(true) }, 45000)
    }
    function follow(event: globalThis.PointerEvent) {
      x = event.clientX
      y = event.clientY
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        wake()
        const node = ref.current
        if (!node) return
        const rect = node.getBoundingClientRect()
        const dx = x - rect.left - rect.width * .52
        const dy = y - rect.top - rect.height * .34
        const distance = Math.max(90, Math.hypot(dx, dy))
        node.style.setProperty('--look-x', dx / distance * rect.width * .028 + 'px')
        node.style.setProperty('--look-y', dy / distance * rect.height * .022 + 'px')
      })
    }
    wake()
    window.addEventListener('pointermove', follow, { passive: true })
    window.addEventListener('keydown', wake)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('keydown', wake)
    }
  }, [])
  const mode = launched ? 'launch' : error || failed ? 'error' : downloading ? 'catch' : sleep ? 'sleep' : 'idle'
  const raised = mode === 'launch' || mode === 'catch' || mode === 'error'
  function start(e: PointerEvent<HTMLButtonElement>, resize: boolean) {
    if (e.button !== 0 || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, resize, start: box }
  }
  function finish() {
    drag.current = null
    for (const [k,v] of Object.entries(box)) setCompanionPref(k, String(v))
  }
  return <div ref={ref} className="nyx-friend" data-mode={mode}
    style={{ width: box.size, height: box.size, left: 'calc((100vw - '+box.size+'px) * '+box.x+')', top: 'calc((100vh - '+box.size+'px) * '+box.y+')' }}
    onLostPointerCapture={finish}
    onKeyDown={e => {
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
      if (!dx && !dy) return
      e.preventDefault()
      e.stopPropagation()
      const next = (e.target as HTMLElement).classList.contains('nyx-size')
        ? { ...box, size: 88 + clamp(box.size - 88 + (dx + dy) * 8, 192) }
        : { ...box, x: clamp(box.x + dx * .02, 1), y: clamp(box.y + dy * .02, 1) }
      move(next)
      for (const [k,v] of Object.entries(next)) setCompanionPref(k, String(v))
    }}
    onPointerMove={e => {
      const d = drag.current
      if (!d || e.pointerId !== d.id) return
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      const w = innerWidth - d.start.size, h = innerHeight - d.start.size
      const size = d.resize ? 88 + clamp(d.start.size + (dx + dy) / 2 - 88, 192) : d.start.size
      move({ size, x: clamp((d.start.x * w + (d.resize ? 0 : dx)) / Math.max(1, innerWidth-size), 1),
        y: clamp((d.start.y * h + (d.resize ? 0 : dy)) / Math.max(1, innerHeight-size), 1) })
    }}>
    <button className="nyx-grab" aria-label={t('Переместить')} onPointerDown={e => start(e, false)} />
    <div className="nyx-pose" aria-hidden="true">
      <img draggable={false} src={raised ? wish : idle} alt="" style={{ filter: color === 'ice' ? 'hue-rotate(-85deg)' : color === 'rose' ? 'hue-rotate(60deg)' : undefined }} />
      <i className="nyx-eye" style={{ left: raised ? '50%' : '48%', top: raised ? '29%' : '34%' }} />
      <i className="nyx-eye" style={{ left: raised ? '58.6%' : '57.4%', top: raised ? '28.3%' : '34%' }} />
      {mode === 'sleep' && <b>z Z</b>}
      {mode === 'error' && <svg viewBox="0 0 42 46"><path d="M17 23L34 42" stroke="#f6ca7a" strokeWidth="6" strokeLinecap="round"/><circle cx="15" cy="15" r="13" fill="#9ceaff55" stroke="#ffdf95" strokeWidth="3"/><path d="M7 14Q8 8 14 7" fill="none" stroke="white" strokeWidth="2"/></svg>}
      {(mode === 'launch' || mode === 'catch') && <span>✦</span>}
    </div>
    <button className="nyx-size" aria-label={t('Изменить размер')} onPointerDown={e => start(e, true)}>↘</button>
  </div>
})
