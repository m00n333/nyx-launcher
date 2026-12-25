import { useCallback, useEffect, useRef, useState } from 'react'
import { checkLauncherUpdate, downloadLauncherUpdate, hasTauri, installLauncherUpdate, onEvent, openUrl } from '../api'
import { IconDownload, IconRefresh } from '../icons'
import { t } from '../i18n'
import { ErrorBox, Modal, ProgressBar, Spinner, toast } from '../ui'

const key = 'adequate.autoUpdate'
const releases = 'https://github.com/m00n333/nyx-launcher/releases/latest'
type Phase = 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'installing'

function message(code: string) {
  switch (code) {
    case 'unsupported': return t('Для этой установки выберите пакет на GitHub.')
    case 'busy': return t('Завершите игру и загрузки перед обновлением.')
    case 'invalid': return t('Пакет не прошёл проверку подписи. Установка отменена.')
    case 'install': return t('Установка отменена или не удалась. Проверьте права доступа.')
    case 'disk': return t('Проверьте свободное место и права записи.')
    default: return t('Не удалось получить обновление. Проверьте соединение и повторите попытку.')
  }
}

export function useLauncherUpdate(blocked: boolean) {
  const [auto, setAuto] = useState(() => localStorage.getItem(key) === '1')
  const [phase, setPhase] = useState<Phase>('idle')
  const [version, setVersion] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [seconds, setSeconds] = useState<number | null>(null)
  const working = useRef(false)
  const enabled = useRef(auto)

  const toggle = (value: boolean) => {
    localStorage.setItem(key, value ? '1' : '0')
    enabled.current = value
    setAuto(value)
    if (!value) setSeconds(null)
  }

  const run = useCallback(async (action: 'check' | 'download' | 'install', background = false) => {
    if (working.current) return
    working.current = true
    setError('')
    setSeconds(null)
    let retry: Phase = 'idle'
    try {
      if (action === 'install') {
        retry = 'ready'
        setPhase('installing')
        await installLauncherUpdate()
        return
      }
      if (action === 'check') {
        setPhase('checking')
        const next = await checkLauncherUpdate()
        setVersion(next ?? '')
        if (!next) { setPhase('current'); return }
        if (!background || !enabled.current) { setPhase('available'); return }
      }
      retry = 'available'
      setPhase('downloading')
      setProgress(0)
      const stop = await onEvent<number>('launcher-download', setProgress)
      try { await downloadLauncherUpdate() } finally { stop?.() }
      setPhase('ready')
      if (background && enabled.current) setSeconds(30)
    } catch (e) {
      const code = String(e)
      setError(code)
      setPhase(code === 'missing' || code === 'invalid' ? 'idle' : retry)
      if (action === 'install') toast(message(code), 'error')
    } finally {
      working.current = false
    }
  }, [])

  useEffect(() => {
    if (!auto || !hasTauri()) return
    const check = () => void run('check', true)
    const start = window.setTimeout(check, 6000)
    const timer = window.setInterval(check, 6 * 60 * 60 * 1000)
    return () => { window.clearTimeout(start); window.clearInterval(timer) }
  }, [auto, run])

  useEffect(() => {
    if (seconds === null || blocked || !auto) return
    const id = window.setInterval(() => {
      if (document.hidden || !document.hasFocus()) return
      if (seconds <= 1) void run('install')
      else setSeconds(seconds - 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [auto, blocked, run, seconds])

  return { auto, toggle, phase, version, error, progress, seconds, blocked, run, later: () => setSeconds(null) }
}

export type LauncherUpdate = ReturnType<typeof useLauncherUpdate>

export function UpdatePrompt({ update: u }: { update: LauncherUpdate }) {
  if (u.phase === 'installing') return <Modal title={t('Обновления')} onClose={() => {}}>
    <div className="row gap"><Spinner /> {t('Установка обновления…')}</div>
  </Modal>
  if (u.seconds === null || u.blocked) return null
  return <Modal title={`Nyx Launcher ${u.version}`} onClose={u.later}>
    <p>{t('Установка и перезапуск через {seconds} с.', { seconds: u.seconds })}</p>
    <ProgressBar percent={u.seconds / 30 * 100} />
    <div className="form-actions">
      <button className="btn" onClick={u.later}>{t('Позже')}</button>
      <button className="btn btn-primary" onClick={() => void u.run('install')}>{t('Установить сейчас')}</button>
    </div>
  </Modal>
}

export function UpdateSection({ update: u, current }: { update: LauncherUpdate; current: string }) {
  const busy = ['checking', 'downloading', 'installing'].includes(u.phase)
  const ready = u.phase === 'ready'
  const available = u.phase === 'available'
  return <section className="section settings-panel">
    <h2>{t('Обновления')}</h2>
    <div className="cache-readout">
      <span className="cache-label">{t('Текущая версия')}</span>
      <span className="cache-value mono">{current || '…'}</span>
    </div>
    <label className="check-row">
      <input type="checkbox" checked={u.auto} onChange={e => u.toggle(e.target.checked)} />
      <span>
        <span className="check-title">{t('Автообновление')}</span>
        <span className="check-hint">{t('Проверять при запуске и каждые 6 часов. Перед установкой будет 30 секунд, чтобы её отложить.')}</span>
      </span>
    </label>
    <div role="status" aria-live="polite">
      {u.phase === 'current' && <span className="check-hint">{t('Установлена последняя версия.')}</span>}
      {u.phase === 'downloading' && <ProgressBar percent={u.progress} />}
      {ready && u.blocked && <span className="check-hint">{message('busy')}</span>}
      {u.error && <ErrorBox text={message(u.error)} />}
    </div>
    <div className="row gap wrap">
      <button className={`btn btn-sm${available || ready ? ' btn-primary' : ''}`}
        disabled={busy || (ready && u.blocked)}
        onClick={() => void u.run(ready ? 'install' : available ? 'download' : 'check')}>
        {busy ? <Spinner /> : available ? <IconDownload size={16} /> : <IconRefresh size={16} />}
        {available ? t('Скачать {version}', { version: u.version })
          : ready ? t('Установить {version} и перезапустить', { version: u.version })
          : u.phase === 'downloading' ? `${t('Загрузка…')} ${u.progress}%`
          : u.phase === 'installing' ? t('Установка обновления…')
          : u.phase === 'checking' ? t('Проверка обновлений…') : t('Проверить обновления')}
      </button>
      <button className="btn btn-sm" onClick={() => void openUrl(releases).catch(() => toast(message('network'), 'error'))}>GitHub ↗</button>
    </div>
  </section>
}
