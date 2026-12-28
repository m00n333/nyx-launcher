import { useState } from 'react'
import { LOCALES, setLocale, t, useLocale, type Locale } from '../i18n'
import { IconCheck, IconSearch } from '../icons'
import { Spinner } from '../ui'

export function useLanguagePicker() {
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

  return { locale, pending, pick }
}

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l')
}

export function filterLanguages(query: string, locale: Locale) {
  const term = normalize(query.trim())
  if (!term) return LOCALES
  const exact = LOCALES.find(({ id }) => id === term)
  if (exact) return [exact]
  const names = [locale, 'en', 'ru'].map(lang => {
    try {
      return new Intl.DisplayNames([lang], { type: 'language' })
    } catch { return undefined }
  })
  return LOCALES.filter(({ id, label }) => normalize(label).includes(term)
    || names.some(n => normalize(n?.of(id) ?? '').includes(term)))
}

export function LanguagePicker({ picker, welcome = false }: {
  picker: ReturnType<typeof useLanguagePicker>
  welcome?: boolean
}) {
  const [query, setQuery] = useState('')
  const { locale, pending, pick } = picker
  const options = filterLanguages(query, locale)
  const prefix = welcome ? 'welcome-locale' : 'language'
  const option = welcome ? 'welcome-locale' : 'language-option'
  return (
    <>
      <div className="search-box language-search">
        <IconSearch size={16} />
        <input type="search" className="input" value={query} placeholder={t('Язык интерфейса')}
          aria-label={t('Язык интерфейса')} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && options.length === 1 && !event.nativeEvent.isComposing) void pick(options[0].id)
          }} />
        <span className="mono" aria-live="polite">{options.length} / {LOCALES.length}</span>
      </div>
      {options.length === 0 && <p className="section-hint" role="status">{t('Ничего не найдено')}</p>}
      <div className={welcome ? 'welcome-locales' : 'language-grid'} role="group" aria-label={t('Язык интерфейса')}>
        {options.map(l => (
          <button key={l.id} type="button" aria-pressed={l.id === locale} lang={l.id}
            className={option + (l.id === locale ? ' selected' : '')} disabled={pending !== null}
            onClick={() => void pick(l.id)}>
            <span className={prefix + '-code mono'} aria-hidden="true">{l.code}</span>
            <span className={prefix + '-name'}>{l.label}</span>
            <span className={prefix + '-check'} aria-hidden="true">
              {pending === l.id ? <Spinner /> : l.id === locale && <IconCheck size={14} />}
            </span>
          </button>
        ))}
      </div>
    </>
  )
}

export function LanguageSection() {
  const picker = useLanguagePicker()
  return (
    <section className="section language-section">
      <div className="section-title-row">
        <div>
          <h2>{t('Язык интерфейса')}</h2>
          <p className="section-hint">
            {t('Язык применяется сразу: меню, настройки, подсказки и сообщения.')}
          </p>
        </div>
        <span className="language-current mono" aria-hidden="true">{picker.locale.toUpperCase()}</span>
      </div>
      <LanguagePicker picker={picker} />
    </section>
  )
}
