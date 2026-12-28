import { useEffect, useRef, useState } from 'react'
import bundled from '../../../themes.json'
import { effectiveColors, normalizeAppearance, type Appearance } from '../../appearance'
import { errorText, openUrl } from '../../api'
import { t } from '../../i18n'
import { Modal, toast } from '../../ui'
import { parseThemeFile, serializeTheme } from './themeFile'

const repo = 'm00n333/nyx-launcher'
const maxBytes = 256 * 1024

export function publicTheme(value: Appearance) {
  return serializeTheme({ ...value, image: null, bgMode: value.bgMode === 'image' ? 'none' : value.bgMode })
}

export function readGallery(raw: unknown) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 200) throw Error(t('Неверный формат каталога'))
  const names = new Set<string>()
  return raw.map(item => {
    const { name, author } = item || {}
    if (![name, author].every(s => typeof s === 'string' && s.trim() && s.length <= 60)
      || names.has(name) || item.appearance?.image || item.appearance?.bgMode === 'image') {
      throw Error(t('Неверный формат каталога'))
    }
    names.add(name)
    return { name: String(name), author: String(author), theme: parseThemeFile(JSON.stringify(item)) }
  })
}

async function download(signal: AbortSignal) {
  const response = await fetch('https://raw.githubusercontent.com/' + repo + '/main/themes.json', {
    signal, cache: 'no-cache', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  })
  if (!response.ok || !response.body) throw Error('GitHub · HTTP ' + response.status)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = '', size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      throw Error(t('Неверный формат каталога'))
    }
    text += decoder.decode(value, { stream: true })
  }
  const raw = JSON.parse(text + decoder.decode())
  const parsed = readGallery(raw)
  try { localStorage.setItem('adequate.gallery.v1', JSON.stringify(raw)) } catch { /* Cache is optional. */ }
  return parsed
}

function initial() {
  try {
    const cache = localStorage.getItem('adequate.gallery.v1')
    if (cache) return readGallery(JSON.parse(cache))
  } catch { /* Fall back to the bundled themes when storage is unavailable or invalid. */ }
  return readGallery(bundled)
}
export default function Gallery({ current, update, close }: {
  current: Appearance, update: (theme: Appearance) => void, close: () => void
}) {
  const [themes, setThemes] = useState(initial)
  const [original] = useState(current)
  const [sharing, setSharing] = useState(false)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const refresh = async () => {
    const controller = new AbortController()
    request.current = controller
    const timer = setTimeout(() => controller.abort(), 12000)
    setBusy(true)
    try {
      const next = await download(controller.signal)
      setThemes(next)
      setStatus('GitHub · ' + next.length)
    } catch (e) { setStatus(t('Ошибка') + ' · ' + errorText(e)) }
    finally { clearTimeout(timer); setBusy(false) }
  }
  return <Modal title={t('Каталог тем')} onClose={close} wide>
    <div className="build-check">
      <div className="widget-links">
        <button className="btn" disabled={busy} onClick={() => void refresh()}>{busy ? t('Загрузка…') : t('Обновить')}</button>
        <button className="btn" onClick={() => setSharing(!sharing)} aria-expanded={sharing}>{t('Предложить тему')}</button>
        <button className="btn" disabled={current === original} onClick={() => update(original)}>{t('Вернуть оформление')}</button>
      </div>
      <span role="status">{status}</span>
      {sharing && <>
        <p>{t('Скопируй JSON без личного фона в публичную заявку на GitHub. После проверки тема появится в каталоге.')}</p>
        <textarea readOnly rows={5} className="mono" value={publicTheme(current)} onFocus={e => e.target.select()} />
        <button className="btn" onClick={() => void openUrl('https://github.com/' + repo + '/issues/new?template=theme.md').catch(e => toast(errorText(e), 'error'))}>GitHub Issues ↗</button>
      </>}
      <div className="theme-gallery">
        {themes.map(({name, author, theme}) => {
          const colors = effectiveColors(theme)
          return <div key={name}>
            <div className="gallery-swatch" style={{ background: colors.bg, color: colors.text }}>
              <span style={{ background: colors.panel, borderRadius: theme.radius }}>
                <b style={{background: theme.accent}}/>{name}
              </span>
            </div>
            <div className="gallery-byline"><span>{author}</span>
              <button className="btn btn-sm" onClick={() => update(normalizeAppearance(theme))}>{t('Применить')}</button>
            </div>
          </div>
        })}
      </div>
      <button className="btn btn-primary" onClick={close}>{t('Закрыть')}</button>
    </div>
  </Modal>
}
