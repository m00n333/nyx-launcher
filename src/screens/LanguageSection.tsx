import { useState } from 'react'
import { LOCALES, setLocale, t, useLocale, type Locale } from '../i18n'
import { IconCheck } from '../icons'
import { Spinner } from '../ui'

export function LanguageSection() {
  const locale = useLocale()
  const [pending, setPending] = useState<Locale | null>(null)

  const pick = async (id: Locale) => {
    if (id === locale || pending) return
    setPending(id)
    try {
      await setLocale(id)
    } finally {
      setPending(null)
    }
  }

  return (
    <section className="section language-section">
      <div className="section-title-row">
        <div>
          <h2>{t('Язык интерфейса')}</h2>
          <p className="section-hint">
            {t('Язык применяется сразу: меню, настройки, подсказки и сообщения.')}
          </p>
        </div>
        <span className="language-current mono" aria-hidden="true">{locale.toUpperCase()}</span>
      </div>
      <div className="language-grid" role="radiogroup" aria-label={t('Язык интерфейса')}>
        {LOCALES.map((l) => {
          const selected = l.id === locale
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`language-option${selected ? ' selected' : ''}`}
              disabled={pending !== null}
              onClick={() => void pick(l.id)}
            >
              <span className="language-code mono">{l.code}</span>
              <span className="language-name">{l.label}</span>
              <span className="language-check" aria-hidden="true">
                {selected && (pending === l.id ? <Spinner /> : <IconCheck size={14} />)}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
