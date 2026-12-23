import { useRef, useState } from 'react'
import { errorText } from '../api'
import {
  APP_ICON_PRESETS,
  DEFAULT_PRESET_ID,
  applyAppIconChoice,
  loadAppIcon,
  prepareCustomIcon,
  saveAppIcon,
  type AppIconChoice,
} from '../appIcon'
import { IconCheck, IconRefresh, IconUpload } from '../icons'
import { Spinner, toast } from '../ui'
import { t } from '../i18n'

const presetLabel = (id: string): string => APP_ICON_PRESETS.find((p) => p.id === id)?.label ?? 'Стандартная'

export function AppIconSection() {
  const [choice, setChoice] = useState<AppIconChoice>(() => loadAppIcon())
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const seq = useRef(0)

  const isDefault = choice.kind === 'preset' && choice.preset === DEFAULT_PRESET_ID
  const currentLabel = choice.kind === 'custom' ? t('Своё фото') : t(presetLabel(choice.preset))

  const choosePreset = async (preset: string) => {
    if (choice.kind === 'preset' && choice.preset === preset && !busy) return
    const next: AppIconChoice = { kind: 'preset', preset }
    try {
      saveAppIcon(next)
    } catch (e) {
      toast(errorText(e), 'error')
      return
    }
    setChoice(next)
    const op = ++seq.current
    setBusy(true)
    try {
      await applyAppIconChoice(next)
      if (op === seq.current) {
        toast(preset === DEFAULT_PRESET_ID ? t('Иконка приложения сброшена') : t('Иконка «{name}» выбрана', { name: t(presetLabel(preset)) }), 'success')
      }
    } catch (e) {
      if (op === seq.current) toast(errorText(e), 'error')
    } finally {
      if (op === seq.current) setBusy(false)
    }
  }

  const pickCustom = async (file: File | undefined) => {
    if (!file) return
    const op = ++seq.current
    setBusy(true)
    try {
      const custom = await prepareCustomIcon(file)
      if (op !== seq.current) return
      const next: AppIconChoice = { kind: 'custom', custom }
      saveAppIcon(next)
      setChoice(next)
      await applyAppIconChoice(next)
      if (op === seq.current) toast(t('Своё фото стало иконкой приложения'), 'success')
    } catch (e) {
      if (op === seq.current) toast(errorText(e), 'error')
    } finally {
      if (op === seq.current) setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="section app-icon-section" aria-busy={busy}>
      <div className="workshop-head">
        <div>
          <h2>{t('Иконка приложения')}</h2>
          <p className="section-hint">
            {t('Выберите один из 18 вариантов или загрузите своё фото. Иконка сразу меняется в окне, доке и ярлыке.')}
          </p>
        </div>
        <div className="workshop-actions">
          <span className="app-icon-current">
            {busy ? <Spinner /> : null}
            {t('Сейчас:')} <strong>{currentLabel}</strong>
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busy || isDefault}
            title={t('Вернуть стандартную иконку')}
            onClick={() => void choosePreset(DEFAULT_PRESET_ID)}
          >
            <IconRefresh size={16} />
            {t('Сбросить')}
          </button>
        </div>
      </div>

      <div className="app-icon-grid" role="radiogroup" aria-label={t('Варианты иконки приложения')}>
        {APP_ICON_PRESETS.map((p) => {
          const selected = choice.kind === 'preset' && choice.preset === p.id
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className="app-icon-tile"
              title={t(p.label)}
              disabled={busy}
              onClick={() => void choosePreset(p.id)}
            >
              <img src={`/app-icons/${p.id}.svg`} alt="" width={52} height={52} loading="lazy" draggable={false} />
              <span>{t(p.label)}</span>
              {selected && (
                <span className="app-icon-check" aria-hidden="true">
                  <IconCheck size={12} />
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className={`app-icon-custom-row${choice.kind === 'custom' ? ' is-selected' : ''}`}>
        <div className="app-icon-custom-preview">
          {choice.kind === 'custom' ? <img src={choice.custom} alt={t('Своё фото')} /> : <IconUpload size={24} />}
        </div>
        <div className="app-icon-custom-copy">
          <span className="appearance-label">{t('Своё фото')}</span>
          <span className="appearance-note">
            {t('PNG, JPEG или WebP. Фото обрежется по центру под квадрат, углы скруглим как у штатной иконки.')}
          </span>
        </div>
        <div className="app-icon-custom-actions">
          {choice.kind === 'custom' && <span className="badge badge-accent">{t('выбрано')}</span>}
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? <Spinner /> : <IconUpload size={16} />}
            {choice.kind === 'custom' ? t('Заменить фото') : t('Загрузить фото')}
          </button>
        </div>
        <input
          ref={fileRef}
          className="sr-only"
          type="file"
          accept="image/*"
          tabIndex={-1}
          onChange={(e) => void pickCustom(e.target.files?.[0])}
        />
      </div>
    </section>
  )
}
