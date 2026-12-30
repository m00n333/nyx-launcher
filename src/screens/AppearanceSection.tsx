import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { errorText } from '../api'
import { t } from '../i18n'
import { MaterialMoon } from '../StarScene'
import { IconCheck, IconDownload, IconRefresh, IconUpload } from '../icons'
import { Modal, toast } from '../ui'
import {
  DEFAULT_APPEARANCE,
  applyAppearance,
  compressImageFile,
  loadAppearance,
  saveAppearance,
  type Appearance,
  type InterfaceStyle,
} from '../appearance'
import { AppearancePreview } from './appearance/Preview'
import { ButtonsPanel, BasePanel, BackgroundPanel, FormPanel, LayoutPanel } from './appearance/Panels'
import { downloadTheme, readThemeFile } from './appearance/themeFile'

type WorkshopTab = 'base' | 'form' | 'background' | 'layout' | 'buttons'

const TABS: { id: WorkshopTab; label: string }[] = [
  { id: 'base', label: 'Основа' },
  { id: 'form', label: 'Форма' },
  { id: 'buttons', label: 'Кнопки' },
  { id: 'background', label: 'Фон и эффекты' },
  { id: 'layout', label: 'Раскладка' },
]

const STYLES: { id: InterfaceStyle; name: string; description: string }[] = [
  { id: 'standard', name: 'Стандартный', description: 'Боковое меню и карточки сборок' },
  { id: 'game', name: 'Игра', description: 'Верхнее меню и панорама с быстрым запуском' },
  { id: 'motion', name: 'Анимации', description: 'Спутники на орбите и плавные переходы' },
  { id: 'material', name: 'Material You', description: 'Оттенки акцента и волны при нажатии' },
]

function StyleSample({ id }: { id: InterfaceStyle }) {
  const motion = id === 'motion'
  const game = id === 'game'
  return (
    <svg className="style-sample" viewBox="0 0 220 104" aria-hidden="true" focusable="false">
      <rect width="220" height="104" fill="var(--bg)" />
      {id === 'material' ? (
        <>
          <rect x="6" y="6" width="46" height="92" rx="12" fill="var(--surface-2)" />
          <rect x="10" y="22" width="38" height="13" rx="7" fill="var(--accent)" />
          <path d="M15 14h16m-16 30h25m-25 11h20m-20 11h26" stroke="var(--muted)" strokeWidth="3" strokeLinecap="round" />
          <rect x="59" y="18" width="155" height="56" rx="14" fill="var(--surface-2)" />
          <path d="M73 33h44" stroke="var(--text)" strokeWidth="5" strokeLinecap="round" />
          <rect x="70" y="46" width="45" height="15" rx="8" fill="var(--accent)" />
          <MaterialMoon sample />
          {[59, 112, 165].map(x => <rect key={x} x={x} y="79" width="49" height="19" rx="8" fill="var(--surface-3)" />)}
        </>
      ) : game ? (
        <>
          <rect x="7" y="6" width="206" height="14" rx="4" fill="var(--rail)" />
          <circle cx="15" cy="13" r="3" fill="var(--rail-text)" />
          <path d="M32 13h20m8 0h19m8 0h19m8 0h19" stroke="var(--rail-muted)" strokeWidth="3" />
          <rect x="7" y="25" width="206" height="50" rx="5" fill="var(--rail)" />
          <path d="M85 75l40-23 13 5 20-10 15 7 28-14 12 4v26q0 5-5 5Z" fill="var(--accent)" opacity=".66" />
          <path d="M107 75l44-14 16 6 46-15v18q0 5-5 5Z" fill="var(--accent)" />
          <path d="M169 31a8 8 0 1 0 9 10 8 8 0 0 1-9-10" fill="var(--rail-text)" />
          <rect x="17" y="36" width="64" height="6" rx="2" fill="var(--rail-text)" />
          <rect x="17" y="53" width="38" height="12" rx="3" fill="var(--accent)" />
          {[7, 77, 147].map(x => <rect key={x} x={x} y="80" width="66" height="18" rx="4" fill="var(--surface)" stroke="var(--line-strong)" />)}
        </>
      ) : (
        <>
          <rect x="6" y="6" width="46" height="92" rx="5" fill={motion ? 'var(--surface)' : 'var(--rail)'} />
          <rect x="11" y="23" width="36" height="10" rx="3" fill="var(--accent)" />
          <path d="M13 14h15m-15 28h27m-27 10h22m-22 10h29m-29 10h23" stroke={motion ? 'var(--muted)' : 'var(--rail-muted)'} strokeWidth="3" />
          <rect x="61" y="9" width="42" height="6" rx="2" fill="var(--text)" />
          <rect x="61" y="22" width="152" height="48" rx="5" fill="var(--surface)" stroke="var(--line)" />
          <rect x="70" y="31" width="42" height="5" rx="2" fill="var(--text)" />
          <rect x="70" y="47" width="40" height="12" rx="3" fill="var(--accent)" />
          {motion ? (
            <g>
              <path d="M133 22h75q5 0 5 5v38q0 5-5 5h-75Z" fill="var(--rail)" />
              <circle cx="173" cy="46" r="15" fill="var(--accent)" />
              <path d="M157 47a16 16 0 0 1 24-15q-16-3-24 15" fill="var(--rail-text)" />
              <g transform="rotate(-20 173 46)" fill="none" stroke="var(--rail-text)">
                <ellipse cx="173" cy="46" rx="29" ry="7" strokeOpacity=".6" />
                <ellipse className="sample-satellite" cx="173" cy="46" rx="29" ry="7" strokeWidth="4" strokeDasharray=".1 124" strokeLinecap="round" />
              </g>
            </g>
          ) : (
            <path d="M171 31a15 15 0 1 0 17 20 15 15 0 0 1-17-20" fill="var(--accent)" />
          )}
          {[61, 113, 165].map(x => <rect key={x} x={x} y="76" width="48" height="22" rx="4" fill="var(--surface)" stroke="var(--line-strong)" />)}
        </>
      )}
    </svg>
  )
}

function StylePicker({ value, onChange }: { value: InterfaceStyle; onChange: (style: InterfaceStyle) => void }) {
  return (
    <section className="section style-picker" aria-labelledby="styles-title">
      <h2 id="styles-title">{t('Стили')}</h2>
      <div className="style-options" role="radiogroup" aria-labelledby="styles-title">
        {STYLES.map(({ id, name, description }) => (
          <label key={id} className="style-option">
            <input
              type="radio"
              className="sr-only"
              name="uiStyle"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
            />
            <span className="style-tile">
              <StyleSample id={id} />
              <span className="style-info">
                <span className="style-name">{t(name)}{value === id && <IconCheck size={17} />}</span>
                <span className="style-description">{t(description)}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
    </section>
  )
}

const Gallery = lazy(() => import('./appearance/Gallery'))

export function AppearanceSection() {
  const [gallery, setGallery] = useState(false)
  const [a, setA] = useState<Appearance>(() => loadAppearance())
  const [tab, setTab] = useState<WorkshopTab>('base')
  const [busy, setBusy] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const themeFileRef = useRef<HTMLInputElement>(null)
  const tabRefs = useRef<Record<WorkshopTab, HTMLButtonElement | null>>({
    base: null,
    form: null,
    background: null,
    layout: null,
    buttons: null,
  })
  const latest = useRef(a)
  latest.current = a
  const lastError = useRef('')

  const update = (patch: Partial<Appearance>) => {
    const next = { ...latest.current, ...patch }
    latest.current = next
    setA(next)
    applyAppearance(next)
  }

  // Debounced save: controls update the preview on every tick, storage on settle.
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        saveAppearance(a)
        lastError.current = ''
      } catch (e) {
        const msg = errorText(e)
        if (lastError.current !== msg) {
          lastError.current = msg
          toast(msg, 'error')
        }
      }
    }, 180)
    return () => window.clearTimeout(id)
  }, [a])

  // Flush the latest state if settings are closed before the debounce fires.
  useEffect(() => {
    return () => {
      try {
        saveAppearance(latest.current)
      } catch {
        // quota error was already reported by the debounced save
      }
    }
  }, [])

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const image = await compressImageFile(file)
      update({ bgMode: 'image', image })
      toast(t('Фон окна обновлён'), 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const importTheme = async (file: File | undefined) => {
    if (!file) return
    try {
      const imported = await readThemeFile(file)
      update(imported)
      toast(t('Тема импортирована'), 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      if (themeFileRef.current) themeFileRef.current.value = ''
    }
  }

  const exportTheme = () => {
    try {
      downloadTheme(latest.current)
      toast(t('Файл темы сохранён'), 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const confirmReset = () => {
    update({ ...DEFAULT_APPEARANCE })
    setResetOpen(false)
    toast(t('Оформление сброшено к стандарту'), 'success')
  }

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIndex = (index + 1) % TABS.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = TABS.length - 1
    if (nextIndex < 0) return
    e.preventDefault()
    const next = TABS[nextIndex]
    setTab(next.id)
    tabRefs.current[next.id]?.focus()
  }

  const workshop = (
    <section className="section workshop">
      {gallery && <Suspense fallback={null}><Gallery current={a} update={update} close={() => setGallery(false)} /></Suspense>}
      <div className="workshop-head">
        <div>
          <h2>{t('Оформление')}</h2>
          <p className="section-hint">{t('Изменения сохраняются автоматически')}</p>
        </div>
        <div className="workshop-actions">
          <button type="button" className="btn btn-sm" onClick={() => setGallery(true)}>{t('Каталог тем')}</button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            title={t('Загрузить тему из JSON')}
            onClick={() => themeFileRef.current?.click()}
          >
            <IconUpload size={16} />
            {t('Импорт')}
          </button>
          <button type="button" className="btn btn-sm" title={t('Сохранить тему в JSON')} onClick={exportTheme}>
            <IconDownload size={16} />
            {t('Экспорт')}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busy}
            title={t('Вернуть стандартное оформление')}
            onClick={() => setResetOpen(true)}
          >
            <IconRefresh size={16} />
            {t('Сбросить всё')}
          </button>
        </div>
      </div>

      <div className="workshop-grid">
        <div className="workshop-controls">
          <div className="tabs workshop-tabs" role="tablist" aria-label={t('Разделы оформления')}>
            {TABS.map((item, index) => {
              const selected = tab === item.id
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[item.id] = el
                  }}
                  id={`appearance-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="appearance-panel"
                  tabIndex={selected ? 0 : -1}
                  className={`tab${selected ? ' active' : ''}`}
                  onClick={() => setTab(item.id)}
                  onKeyDown={(e) => onTabKeyDown(e, index)}
                >
                  {t(item.label)}
                </button>
              )
            })}
          </div>

          <div
            id="appearance-panel"
            role="tabpanel"
            aria-labelledby={`appearance-tab-${tab}`}
            className="workshop-panel"
          >
            {tab === 'base' && <BasePanel a={a} update={update} />}
            {tab === 'form' && <FormPanel a={a} update={update} />}
            {tab === 'background' && (
              <BackgroundPanel a={a} update={update} busy={busy} onChooseFile={() => fileRef.current?.click()} />
            )}
            {tab === 'buttons' && <ButtonsPanel a={a} update={update} />}
            {tab === 'layout' && <LayoutPanel a={a} update={update} />}
          </div>
        </div>

        <div className="studio-aside">
          <label className="winter-option">
            <span className="winter-title">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                {[0, 60, 120, 180, 240, 300].map(angle => (
                  <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 12V1m-3 2 3 3 3-3" />
                ))}
              </svg>
              {t('Зимний стиль')}
            </span>
            <span className="winter-description">{t('Снег и лунная панорама')}</span>
            <input
              type="checkbox"
              role="switch"
              className="sr-only"
              aria-label={t('Зимний стиль')}
              checked={a.winter}
              onChange={e => update({ winter: e.target.checked })}
            />
            <span className="winter-track" aria-hidden="true" />
          </label>
          <AppearancePreview />
        </div>
      </div>

      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/*"
        tabIndex={-1}
        onChange={(e) => void pickFile(e.target.files?.[0])}
      />
      <input
        ref={themeFileRef}
        className="sr-only"
        type="file"
        accept="application/json,.json"
        tabIndex={-1}
        onChange={(e) => void importTheme(e.target.files?.[0])}
      />

      {resetOpen && (
        <Modal title={t('Сбросить оформление?')} onClose={() => setResetOpen(false)}>
          <div className="form">
            <p className="appearance-reset-text">
              {t('Вернуть стандартный вид: тему «Бумага», кобальтовый акцент, радиус 12 px, стандартную плотность и фон без изображения. Аккаунты, сборки и профили не затрагиваются.')}
            </p>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setResetOpen(false)}>
                {t('Отмена')}
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmReset}>
                {t('Сбросить всё')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )

  return (
    <>
      <StylePicker value={a.uiStyle} onChange={(uiStyle) => update({ uiStyle })} />
      {workshop}
    </>
  )
}
