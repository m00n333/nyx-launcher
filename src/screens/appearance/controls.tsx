import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { sanitizeHex } from '../../appearance'
import { t } from '../../i18n'
import { IconRefresh } from '../../icons'

export function rangeFill(percent: number): CSSProperties {
  return { '--fill': `${Math.min(100, Math.max(0, percent))}%` } as CSSProperties
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((opt) => {
        const selected = opt.id === value
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`segmented-option${selected ? ' active' : ''}`}
            onClick={() => {
              if (!selected) onChange(opt.id)
            }}
          >
            {t(opt.label)}
          </button>
        )
      })}
    </div>
  )
}

export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  disabled = false,
  hint,
  format,
  className = '',
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  disabled?: boolean
  hint?: string
  format?: (value: number) => string
  className?: string
  onChange: (value: number) => void
}) {
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0
  const text = format ? format(value) : String(value)
  return (
    <label className={`range-field${disabled ? ' disabled' : ''}${className ? ` ${className}` : ''}`}>
      <span className="range-head">
        <span className="range-label">{label}</span>
        <span className="range-value mono">{text}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={rangeFill(percent)}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function ThemeColorField({
  label,
  value,
  themeValue,
  onChange,
}: {
  label: string
  value: string | null
  themeValue: string
  onChange: (value: string | null) => void
}) {
  const current = value ?? themeValue
  const [draft, setDraft] = useState(current)
  const [invalid, setInvalid] = useState(false)
  const skipCommit = useRef(false)

  useEffect(() => {
    setDraft(current)
    setInvalid(false)
  }, [current])

  const onText = (text: string) => {
    setDraft(text)
    const trimmed = text.trim()
    if (/^#?[0-9a-f]{6}$/i.test(trimmed)) {
      setInvalid(false)
      onChange(sanitizeHex(trimmed, current))
      return
    }
    setInvalid(!/^#?[0-9a-f]{0,6}$/i.test(trimmed))
  }

  const commitDraft = () => {
    if (skipCommit.current) {
      skipCommit.current = false
      setDraft(current)
      setInvalid(false)
      return
    }
    const trimmed = draft.trim()
    if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
      const clean = sanitizeHex(trimmed, current)
      if (clean !== current) onChange(clean)
      setDraft(clean)
    } else {
      setDraft(current)
    }
    setInvalid(false)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur()
    } else if (e.key === 'Escape') {
      skipCommit.current = true
      setDraft(current)
      setInvalid(false)
      e.currentTarget.blur()
    }
  }

  return (
    <div className="color-setting">
      <div className="color-setting-head">
        <span className="color-setting-label">{label}</span>
        <span className={`color-origin${value ? ' custom' : ''}`}>{value ? t('свой') : t('из темы')}</span>
      </div>
      <div className="color-setting-controls">
        <input
          type="color"
          className="color-input"
          value={current}
          aria-label={t('{label}: выбрать цвет', { label })}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          className={`input color-hex mono${invalid ? ' invalid' : ''}`}
          value={draft}
          aria-label={t('{label}: HEX-код', { label })}
          aria-invalid={invalid}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          onChange={(e) => onText(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          className="btn btn-sm btn-ghost color-reset"
          disabled={!value}
          title={t('Вернуть цвет «{label}» из темы', { label })}
          aria-label={t('Вернуть цвет «{label}» из темы', { label })}
          onClick={() => onChange(null)}
        >
          <IconRefresh size={15} />
        </button>
      </div>
    </div>
  )
}
