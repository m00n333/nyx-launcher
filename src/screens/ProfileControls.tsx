import { useId } from 'react'
import { t } from '../i18n'
import { IconMinus, IconPlus } from '../icons'

export function JavaChoices({ major, manual, change }: {
  major: number | null
  manual: boolean
  change: (major: number | null) => void
}) {
  const id = useId()
  const label = t('Версия Java для сборки')
  const hint = manual
    ? t('Используется указанный путь к Java')
    : major === null
      ? t('Выбирается автоматически под версию Minecraft')
      : t('Если Java {major} нет, Nyx скачает её при сохранении', { major })
  return (
    <div className="field">
      <span className="field-label" id={id}>{label}</span>
      <div className="java-choices" role="radiogroup" aria-labelledby={id} aria-describedby={id + '-hint'} aria-disabled={manual}>
        {[null, 8, 17, 21, 25].map(version => (
          <label key={version ?? 'auto'}>
            <input
              type="radio" className="sr-only" name={id} disabled={manual}
              checked={!manual && major === version} onChange={() => change(version)}
              aria-label={version === null ? t('Автоматически') : 'Java ' + version}
            />
            <span>{version ?? t('Авто')}</span>
          </label>
        ))}
      </div>
      <span className="field-hint" id={id + '-hint'}>{hint}</span>
    </div>
  )
}

export function NumberField({ label, hint, value, change, step = 1 }: {
  label: string
  hint: string
  value: number | ''
  change: (next: number | '') => void
  step?: number
}) {
  const id = useId()
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="number-field">
        <input
          id={id} aria-describedby={id + '-hint'} type="number" min={0} step={step} value={value}
          onChange={e => change(e.target.value === '' ? '' : Number(e.target.value))}
          onBlur={() => change(Math.max(0, Math.floor(Number(value))))}
        />
        <button type="button" aria-label={label + ' −' + step} disabled={Number(value) <= 0}
          onClick={() => change(Math.max(0, Number(value) - step))}><IconMinus /></button>
        <button type="button" aria-label={label + ' +' + step}
          onClick={() => change(Math.max(0, Number(value)) + step)}><IconPlus /></button>
      </div>
      <span className="field-hint" id={id + '-hint'}>{hint}</span>
    </div>
  )
}
