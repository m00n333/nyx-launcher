import { useState } from 'react'
import bundled from '../../../themes.json'
import { effectiveColors, normalizeAppearance, type Appearance } from '../../appearance'
import { t } from '../../i18n'
import { Modal } from '../../ui'
import { parseThemeFile } from './themeFile'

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

const themes = readGallery(bundled)

export default function Gallery({ current, update, close }: {
  current: Appearance, update: (theme: Appearance) => void, close: () => void
}) {
  const [original] = useState(current)
  return <Modal title={t('Каталог тем')} onClose={close} wide>
    <div className="build-check">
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
      <div className="form-actions">
        <button className="btn" onClick={() => update(original)}>{t('Вернуть оформление')}</button>
        <button className="btn btn-primary" onClick={close}>{t('Закрыть')}</button>
      </div>
    </div>
  </Modal>
}
