import {
  ACCENTS,
  BUTTON_DEFAULTS,
  DEFAULT_APPEARANCE,
  GRADIENTS,
  SKINS,
  accentInk,
  contrastRatio,
  customGradientCss,
  effectiveColors,
  type Alignment,
  type Appearance,
  type BgMode,
  type CardsMode,
  type Density,
  type SidebarMode,
} from '../../appearance'
import { t } from '../../i18n'
import { IconPlay, IconCheck, IconTrash, IconUpload } from '../../icons'
import { RangeField, SegmentedControl, ThemeColorField } from './controls'

export interface PanelProps {
  a: Appearance
  update: (patch: Partial<Appearance>) => void
}

const BG_MODES: { id: BgMode; label: string }[] = [
  { id: 'none', label: 'Без фона' },
  { id: 'gradient', label: 'Градиент' },
  { id: 'image', label: 'Изображение' },
]

const DENSITY_OPTIONS: { id: Density; label: string }[] = [
  { id: 'compact', label: 'Компактный' },
  { id: 'standard', label: 'Стандартный' },
  { id: 'spacious', label: 'Просторный' },
]

const BORDER_OPTIONS: { id: '0' | '1' | '2'; label: string }[] = [
  { id: '0', label: 'Без рамок' },
  { id: '1', label: 'Тонкие' },
  { id: '2', label: 'Плотные' },
]

const SIDEBAR_OPTIONS: { id: SidebarMode; label: string }[] = [
  { id: 'full', label: 'Полный' },
  { id: 'compact', label: 'Только иконки' },
]

const CARDS_OPTIONS: { id: CardsMode; label: string }[] = [
  { id: 'grid', label: 'Сетка' },
  { id: 'list', label: 'Компактный список' },
]

function formatRatio(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

export function BasePanel({ a, update }: PanelProps) {
  const skin = SKINS.find((s) => s.id === a.skin) || SKINS[0]
  const palette = effectiveColors(a)
  const textContrast = contrastRatio(palette.text, palette.panel)
  const buttonContrast = contrastRatio(accentInk(a.accent), a.accent)
  const hasCustomColors = a.bgColor !== null || a.panelColor !== null || a.textColor !== null
  const warnings: string[] = []
  if (textContrast < 4.5) {
    warnings.push(t('Контраст текста и панелей {ratio}:1 — ниже 4,5:1, читать интерфейс будет труднее.', { ratio: formatRatio(textContrast) }))
  }
  if (buttonContrast < 4.5) {
    warnings.push(t('Контраст текста на акцентной кнопке {ratio}:1 — ниже 4,5:1.', { ratio: formatRatio(buttonContrast) }))
  }

  return (
    <>
      <div className="appearance-block">
        <div className="appearance-label">{t('Тема окна')}</div>
        <div className="skin-grid" role="radiogroup" aria-label={t('Тема окна')}>
          {SKINS.map((s) => {
            const selected = a.skin === s.id
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`skin-card${selected ? ' selected' : ''}`}
                onClick={() => update({ skin: s.id, bgColor: null, panelColor: null, textColor: null })}
              >
                <span className="skin-preview" style={{ background: s.preview }}>
                  <span className="skin-preview-panel" style={{ background: s.panel }} />
                  <span className="skin-preview-text" style={{ background: s.text }} />
                  <span className="skin-preview-accent" style={{ background: a.accent }} />
                  {selected && (
                    <span className="skin-check">
                      <IconCheck size={14} />
                    </span>
                  )}
                </span>
                <span className="skin-card-name">{t(s.label)}</span>
              </button>
            )
          })}
        </div>
        <p className="appearance-note">{t('«Бумага» — светлый стандарт с чернильной навигацией, «Терракота» — тёплый светлый вариант. «Графит», «Полночная синяя», «Киберпанк» и «Аврора» — тёмные темы. Выбор темы сбрасывает свои цвета.')}</p>
      </div>

      <div className="appearance-block">
        <div className="block-head">
          <div>
            <div className="appearance-label">{t('Свои цвета')}</div>
            <p className="appearance-note">{t('Переопределяют палитру выбранной темы. «С темы» возвращает цвет из пресета.')}</p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={!hasCustomColors}
            onClick={() => update({ bgColor: null, panelColor: null, textColor: null })}
          >
            {t('Вернуть цвета темы')}
          </button>
        </div>
        <div className="theme-colors">
          <ThemeColorField
            label={t('Фон окна')}
            value={a.bgColor}
            themeValue={skin.bg}
            onChange={(bgColor) => update({ bgColor })}
          />
          <ThemeColorField
            label={t('Панели')}
            value={a.panelColor}
            themeValue={skin.panel}
            onChange={(panelColor) => update({ panelColor })}
          />
          <ThemeColorField
            label={t('Текст')}
            value={a.textColor}
            themeValue={skin.text}
            onChange={(textColor) => update({ textColor })}
          />
        </div>
      </div>

      <div className="appearance-block">
        <div className="appearance-label">{t('Акцентный цвет')}</div>
        <div className="accent-row">
          <div className="accent-swatches" role="radiogroup" aria-label={t('Акцентный цвет')}>
            {ACCENTS.map((accent) => {
              const selected = a.accent === accent.value
              return (
                <button
                  key={accent.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={t(accent.label)}
                  title={t(accent.label)}
                  className={`accent-swatch${selected ? ' selected' : ''}`}
                  style={{ background: accent.value, color: accentInk(accent.value) }}
                  onClick={() => update({ accent: accent.value })}
                >
                  {selected && <IconCheck size={16} />}
                </button>
              )
            })}
          </div>
          <label className="accent-custom" title={t('Выбрать свой акцентный цвет')}>
            <input
              type="color"
              className="color-input"
              value={a.accent}
              aria-label={t('Свой акцентный цвет')}
              onChange={(e) => update({ accent: e.target.value })}
            />
            <span className="accent-custom-text">
              <span className="accent-custom-label">{t('Свой цвет')}</span>
              <span className="accent-custom-code mono">{a.accent.toUpperCase()}</span>
            </span>
          </label>
        </div>
        <p className="appearance-note">
          {t('Основная кнопка, фокус и небольшие маркеры. Остальные состояния остаются нейтральными.')}
        </p>
      </div>

      {warnings.length > 0 && <p className="appearance-contrast-hint">{warnings.join(' ')}</p>}
    </>
  )
}

export function FormPanel({ a, update }: PanelProps) {
  const borderValue = a.borderWidth === 0 ? '0' : a.borderWidth === 2 ? '2' : '1'

  return (
    <>
      <div className="appearance-block">
        <div className="appearance-label">{t('Скругление')}</div>
        <RangeField
          label={t('Радиус углов')}
          value={a.radius}
          min={0}
          max={20}
          step={1}
          format={(v) => `${v} px`}
          hint={t('0 — строгие прямые углы, 20 — мягкие панели и кнопки.')}
          onChange={(radius) => update({ radius })}
        />
      </div>

      <div className="appearance-block">
        <div className="appearance-label">{t('Плотность')}</div>
        <SegmentedControl
          label={t('Плотность интерфейса')}
          value={a.density}
          options={DENSITY_OPTIONS}
          onChange={(density) => update({ density })}
        />
        <p className="appearance-note">{t('Меняет высоту строк и кнопок, отступы панелей и шаг сеток.')}</p>
      </div>

      <div className="appearance-block">
        <div className="appearance-label">{t('Границы')}</div>
        <div className="subfield">
          <span className="subfield-label">{t('Толщина')}</span>
          <SegmentedControl
            label={t('Толщина границ')}
            value={borderValue}
            options={BORDER_OPTIONS}
            onChange={(v) => {
              const borderWidth = v === '0' ? 0 : v === '2' ? 2 : 1
              update({ borderWidth })
            }}
          />
        </div>
        <RangeField
          label={t('Прозрачность границ')}
          value={a.borderOpacity}
          min={0}
          max={30}
          step={1}
          disabled={a.borderWidth === 0}
          format={(v) => `${v}%`}
          hint={
            a.borderWidth === 0
              ? t('При толщине «Без рамок» контуры скрыты.')
              : t('Влияет на разделители, поля и внутренние контуры.')
          }
          onChange={(borderOpacity) => update({ borderOpacity })}
        />
      </div>
    </>
  )
}

export function BackgroundPanel({
  a,
  update,
  busy,
  onChooseFile,
}: PanelProps & { busy: boolean; onChooseFile: () => void }) {
  const hasCustomBg = a.bgMode === 'gradient' || (a.bgMode === 'image' && !!a.image)
  const showBgBlur = a.bgMode === 'image' && !!a.image

  return (
    <>
      <div className="appearance-block">
        <div className="appearance-label">{t('Фон окна')}</div>
        <SegmentedControl
          label={t('Тип фона')}
          value={a.bgMode}
          options={BG_MODES}
          onChange={(bgMode) => update({ bgMode })}
        />

        {a.bgMode === 'gradient' && (
          <>
            <div className="gradient-grid" role="radiogroup" aria-label={t('Градиент фона')}>
              {GRADIENTS.map((g) => {
                const selected = a.gradient === g.id
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`gradient-card${selected ? ' selected' : ''}`}
                    style={{ background: g.css }}
                    onClick={() => update({ gradient: g.id })}
                  >
                    <span className="gradient-card-label">{t(g.label)}</span>
                    {selected && (
                      <span className="gradient-check">
                        <IconCheck size={14} />
                      </span>
                    )}
                  </button>
                )
              })}
              <button
                type="button"
                role="radio"
                aria-checked={a.gradient === 'custom'}
                className={`gradient-card${a.gradient === 'custom' ? ' selected' : ''}`}
                style={{ background: customGradientCss(a) }}
                onClick={() => update({ gradient: 'custom' })}
              >
                <span className="gradient-card-label">{t('Свой градиент')}</span>
                {a.gradient === 'custom' && (
                  <span className="gradient-check">
                    <IconCheck size={14} />
                  </span>
                )}
              </button>
            </div>

            {a.gradient === 'custom' && (
              <div className="gradient-custom-row">
                <label className="color-field">
                  <span>{t('Цвет 1')}</span>
                  <input
                    type="color"
                    className="color-input"
                    value={a.gradFrom}
                    onChange={(e) => update({ gradFrom: e.target.value })}
                  />
                </label>
                <label className="color-field">
                  <span>{t('Цвет 2')}</span>
                  <input
                    type="color"
                    className="color-input"
                    value={a.gradTo}
                    onChange={(e) => update({ gradTo: e.target.value })}
                  />
                </label>
                <RangeField
                  className="gradient-angle"
                  label={t('Угол')}
                  value={a.gradAngle}
                  min={0}
                  max={360}
                  step={5}
                  format={(v) => `${v}°`}
                  onChange={(gradAngle) => update({ gradAngle })}
                />
              </div>
            )}
          </>
        )}

        {a.bgMode === 'image' &&
          (a.image ? (
            <>
              <div className="bg-image-preview" style={{ backgroundImage: `url("${a.image}")` }}>
                <span className="bg-image-dim" style={{ background: `rgba(0, 0, 0, ${a.dim / 100})` }} />
              </div>
              <div className="row gap wrap bg-image-actions">
                <button type="button" className="btn btn-sm" disabled={busy} onClick={onChooseFile}>
                  <IconUpload size={16} />
                  {busy ? t('Обработка…') : t('Заменить')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={busy}
                  onClick={() => update({ image: null, bgMode: 'none' })}
                >
                  <IconTrash size={16} />
                  {t('Убрать')}
                </button>
              </div>
            </>
          ) : (
            <div className="bg-image-empty">
              <div>
                <div className="bg-image-title">{t('Фоновое изображение')}</div>
                <div className="bg-image-hint">
                  {t('PNG, JPG или WebP. Картинка сжимается до 1920px и хранится локально.')}
                </div>
              </div>
              <button type="button" className="btn" disabled={busy} onClick={onChooseFile}>
                <IconUpload size={16} />
                {busy ? t('Обработка…') : t('Выбрать изображение')}
              </button>
            </div>
          ))}

        {(hasCustomBg || showBgBlur) && (
          <div className="appearance-range-stack">
            {hasCustomBg && (
              <RangeField
                label={t('Затемнение фона')}
                value={a.dim}
                min={0}
                max={85}
                step={1}
                format={(v) => `${v}%`}
                hint={t('Приглушает фон, чтобы текст и панели оставались читаемыми. Комфортный диапазон — 40–50%.')}
                onChange={(dim) => update({ dim })}
              />
            )}
            {showBgBlur && (
              <RangeField
                label={t('Размытие фона')}
                value={a.bgBlur}
                min={0}
                max={24}
                step={1}
                format={(v) => `${v} px`}
                hint={t('Размывает только фоновое изображение; слой выходит за края, чтобы не было светлой рамки.')}
                onChange={(bgBlur) => update({ bgBlur })}
              />
            )}
          </div>
        )}
      </div>

      <div className="appearance-block">
        <div className="appearance-label">{t('Панели')}</div>
        <div className="appearance-range-stack">
          <RangeField
            label={t('Прозрачность панелей')}
            value={a.panelOpacity}
            min={50}
            max={100}
            step={1}
            format={(v) => `${v}%`}
            hint={t('При 100% панели непрозрачны. Ниже — сквозь них виден фон.')}
            onChange={(panelOpacity) => update({ panelOpacity })}
          />
          <RangeField
            label={t('Размытие под панелями')}
            value={a.panelBlur}
            min={0}
            max={24}
            step={1}
            format={(v) => `${v} px`}
            hint={t('Заметно при прозрачности ниже 100%. Модалки, тосты и очередь загрузок остаются почти непрозрачными.')}
            onChange={(panelBlur) => update({ panelBlur })}
          />
        </div>
      </div>
    </>
  )
}

const alignmentGroups = [
  { key: 'menuAlign', label: 'Меню' },
  { key: 'actionsAlign', label: 'Действия' },
  { key: 'formsAlign', label: 'Формы' },
] as const

const alignmentLabels: Record<Alignment, string> = {
  left: 'По левому краю',
  center: 'По центру',
  right: 'По правому краю',
}

export function LayoutPanel({ a, update }: PanelProps) {
  const hasCustomAlignment = alignmentGroups.some(({ key }) => a[key] !== DEFAULT_APPEARANCE[key])

  return (
    <>
      <div className="appearance-block">
        <div className="section-title-row">
          <div className="appearance-label">{t('Выравнивание кнопок')}</div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={!hasCustomAlignment}
            onClick={() => update({
              menuAlign: DEFAULT_APPEARANCE.menuAlign,
              actionsAlign: DEFAULT_APPEARANCE.actionsAlign,
              formsAlign: DEFAULT_APPEARANCE.formsAlign,
            })}
          >
            {t('Сбросить')}
          </button>
        </div>
        {alignmentGroups.map(({ key, label }) => (
          <div className="alignment-row" key={key}>
            <div>
              <div className="appearance-label">{t(label)}</div>
              <div className="appearance-note">{t(alignmentLabels[a[key]])}</div>
            </div>
            <div className="segmented" role="radiogroup" aria-label={t(label)}>
              {(['left', 'center', 'right'] as const).map((position) => (
                <label key={position} className="alignment-choice" title={t(alignmentLabels[position])}>
                  <input
                    type="radio"
                    className="sr-only"
                    name={key}
                    value={position}
                    aria-label={t(alignmentLabels[position])}
                    checked={a[key] === position}
                    onChange={() => update({ [key]: position })}
                  />
                  <span className={`segmented-option align-${position}`} aria-hidden="true">
                    <i /><i /><i />
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="appearance-block">
        <div className="appearance-label">{t('Сайдбар')}</div>
        <SegmentedControl
          label={t('Режим сайдбара')}
          value={a.sidebar}
          options={SIDEBAR_OPTIONS}
          onChange={(sidebar) => update({ sidebar })}
        />
        <p className="appearance-note">
          {t('Компактный режим оставляет только иконки и показывает подписи во всплывающих подсказках. На узком окне он включается сам.')}
        </p>
      </div>

      <div className="appearance-block">
        <div className="appearance-label">{t('Карточки')}</div>
        <SegmentedControl
          label={t('Стиль карточек')}
          value={a.cards}
          options={CARDS_OPTIONS}
          onChange={(cards) => update({ cards })}
        />
        <p className="appearance-note">
          {t('Влияет на «Миры» и библиотеку скинов и плащей: плитка или компактный список в одну строку.')}
        </p>
      </div>
    </>
  )
}

const pixels = (v: number) => `${v} px`

export function ButtonsPanel({ a, update }: PanelProps) {
  return <>
    <div className="appearance-block">
      <div className="section-title-row">
        <div className="appearance-label">{t('Меню')}</div>
        <button className="btn btn-sm btn-ghost" onClick={() => update(BUTTON_DEFAULTS)}>{t('Сбросить кнопки')}</button>
      </div>
      <div className="theme-colors">
        <ThemeColorField label={t('Фон меню')} value={a.navColor}
          themeValue={getComputedStyle(document.documentElement).getPropertyValue('--rail').trim() || '#111111'}
          onChange={navColor => update({ navColor })} />
        <ThemeColorField label={t('Активный раздел')} value={a.navActive}
          themeValue={a.accent} onChange={navActive => update({ navActive })} />
      </div>
      <RangeField label={t('Размер значков')} value={a.navIcon} min={15} max={24} format={pixels} onChange={navIcon => update({ navIcon })} />
      <RangeField label={t('Радиус углов')} value={a.navRadius ?? Math.round(a.radius * 2 / 3) + 2}
        min={0} max={32} format={pixels} onChange={navRadius => update({ navRadius })} />
    </div>
    <div className="appearance-block">
      <div className="appearance-label">{t('Играть')}</div>
      <div className="launch-sample" aria-hidden="true">
        <span className="btn btn-lg hero-play play-cta">
          <span className="play-cta-emblem"><IconPlay size={20} /></span>
          <span className="play-cta-title">{t('Играть')}</span>
        </span>
      </div>
      <SegmentedControl<Appearance['playLook']> label={t('Играть')} value={a.playLook}
        options={[{ id: 'orbit', label: 'Орбита' }, { id: 'solid', label: 'Однотонная' }, { id: 'gradient', label: 'Градиент' }]}
        onChange={playLook => update({ playLook })} />
      <ThemeColorField label={t('Акцентный цвет')} value={a.playColor} themeValue={a.accent} onChange={playColor => update({ playColor })} />
      <RangeField label={t('Высота кнопки')} value={a.playHeight ?? ({ compact: 52, standard: 56, spacious: 60 })[a.density]}
        min={44} max={80} format={pixels} onChange={playHeight => update({ playHeight })} />
      <RangeField label={t('Радиус углов')} value={a.playRadius ?? a.radius}
        min={0} max={40} format={pixels} onChange={playRadius => update({ playRadius })} />
      <label className="check"><input type="checkbox" checked={a.playIcon}
        onChange={e => update({ playIcon: e.target.checked })} />{t('Значок запуска')}</label>
    </div>
  </>
}
