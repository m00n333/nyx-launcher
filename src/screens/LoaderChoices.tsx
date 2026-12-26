import { t } from '../i18n'

export const LOADERS: { id: string; label: string }[] = [
  { id: 'vanilla', label: 'Vanilla (без загрузчика)' },
  { id: 'fabric', label: 'Fabric' },
  { id: 'quilt', label: 'Quilt' },
  { id: 'forge', label: 'Forge' },
  { id: 'neoforge', label: 'NeoForge' },
]

export function LoaderChoices({ value, change }: { value: string; change: (id: string) => void }) {
  return (
    <div className="field" role="group" aria-label={t('Загрузчик')}>
      <span className="field-label">{t('Загрузчик')}</span>
      <div className="loader-choices">
        {LOADERS.map(l => (
          <button type="button" key={l.id} aria-pressed={value === l.id} title={t(l.label)}
            onClick={() => { if (value !== l.id) change(l.id) }}>
            {l.id === 'vanilla' ? 'Vanilla' : l.label}
          </button>
        ))}
      </div>
    </div>
  )
}
