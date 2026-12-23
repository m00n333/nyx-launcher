import { useRef, useState } from 'react'
import { errorText } from '../api'
import { SKINS, applyAppearance, loadAppearance, saveAppearance, withSkinPreset, type Appearance, type SkinId } from '../appearance'
import { LOCALES, setLocale, t, useLocale, type Locale } from '../i18n'
import { IconCheck, IconChevronLeft, IconChevronRight, NyxMark } from '../icons'
import { Spinner, toast } from '../ui'

const SKIN_BLURBS: Record<SkinId, string> = {
  paper: 'Тёплая бумага и чернильная навигация',
  graphite: 'Строгий графит без лишнего шума',
  midnight: 'Глубокий синий и мягкое свечение',
  cyberpunk: 'Неон, контраст и ночной город',
  aurora: 'Изумрудное сияние полярной ночи',
  terracotta: 'Тёплая глина и мягкий закат',
}

type Step = 'language' | 'design'

export function WelcomeModal({ onDone }: { onDone: () => void }) {
  const locale = useLocale()
  const [step, setStep] = useState<Step>('language')
  const [pending, setPending] = useState<Locale | null>(null)
  const original = useRef<Appearance>(loadAppearance())
  const [chosen, setChosen] = useState<SkinId | null>(null)

  const pickLocale = async (id: Locale) => {
    if (id === locale || pending) return
    setPending(id)
    try {
      await setLocale(id)
    } finally {
      setPending(null)
    }
  }

  const pickSkin = (skin: SkinId) => {
    setChosen(skin)
    applyAppearance(withSkinPreset(original.current, skin))
  }

  const skipDesign = () => {
    applyAppearance(original.current)
    onDone()
  }

  const finish = () => {
    if (chosen) {
      const next = withSkinPreset(original.current, chosen)
      try {
        saveAppearance(next)
      } catch (e) {
        toast(errorText(e), 'error')
        return
      }
      applyAppearance(next)
    }
    onDone()
  }

  return (
    <div className="welcome-backdrop">
      <div className="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <header className="welcome-head">
          <div className="welcome-brand">
            <span className="welcome-mark">
              <NyxMark size={42} />
            </span>
            <div>
              <div className="welcome-brand-name">Nyx Launcher</div>
              <div className="welcome-brand-sub mono">{t('Первый запуск')}</div>
            </div>
          </div>
          <div className="welcome-steps mono" aria-label={t('Шаги настройки')}>
            <span className={`welcome-step${step === 'language' ? ' active' : ' done'}`}>
              <i>01</i>
              {t('Язык')}
            </span>
            <span className="welcome-step-line" aria-hidden="true" />
            <span className={`welcome-step${step === 'design' ? ' active' : ''}`}>
              <i>02</i>
              {t('Дизайн')}
            </span>
          </div>
        </header>

        {step === 'language' ? (
          <div className="welcome-body">
            <div className="welcome-intro">
              <div className="welcome-kicker mono">{t('Добро пожаловать')}</div>
              <h2 id="welcome-title">{t('Выбери язык интерфейса')}</h2>
              <p>
                {t('На нём будет говорить лаунчер: меню, настройки, подсказки и сообщения. Язык всегда можно сменить в настройках.')}
              </p>
            </div>
            <div className="welcome-locales" role="radiogroup" aria-label={t('Язык интерфейса')}>
              {LOCALES.map((l) => {
                const selected = l.id === locale
                return (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`welcome-locale${selected ? ' selected' : ''}`}
                    disabled={pending !== null}
                    onClick={() => void pickLocale(l.id)}
                  >
                    <span className="welcome-locale-code mono">{l.code}</span>
                    <span className="welcome-locale-name">{l.label}</span>
                    <span className="welcome-locale-check" aria-hidden="true">
                      {selected && (pending === l.id ? <Spinner /> : <IconCheck size={14} />)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="welcome-body">
            <div className="welcome-intro">
              <div className="welcome-kicker mono">{t('Почти готово')}</div>
              <h2 id="welcome-title">{t('Выбери дизайн лаунчера')}</h2>
              <p>
                {t('Шесть тем на выбор — от светлой бумаги до неоновой ночи. Дизайн можно поменять в любой момент в настройках.')}
              </p>
            </div>
            <div className="welcome-skins" role="radiogroup" aria-label={t('Дизайн лаунчера')}>
              {SKINS.map((s) => {
                const selected = chosen === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`welcome-skin${selected ? ' selected' : ''}`}
                    onClick={() => pickSkin(s.id)}
                  >
                    <span className="welcome-skin-preview" style={{ background: s.preview }}>
                      <span className="welcome-skin-side" style={{ background: s.panel }} />
                      <span className="welcome-skin-panel" style={{ background: s.panel }}>
                        <i style={{ background: s.text }} />
                        <i style={{ background: s.text }} />
                        <b style={{ background: original.current.accent }} />
                      </span>
                      {selected && (
                        <span className="skin-check">
                          <IconCheck size={14} />
                        </span>
                      )}
                    </span>
                    <span className="welcome-skin-copy">
                      <span className="welcome-skin-name">{t(s.label)}</span>
                      <span className="welcome-skin-blurb">{t(SKIN_BLURBS[s.id])}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <footer className="welcome-foot">
          {step === 'language' ? (
            <>
              <span className="welcome-foot-note">{t('Язык применяется сразу')}</span>
              <button type="button" className="btn btn-primary welcome-next" disabled={pending !== null} onClick={() => setStep('design')}>
                {t('Далее')}
                <IconChevronRight size={16} />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setStep('language')}>
                <IconChevronLeft size={16} />
                {t('Назад')}
              </button>
              <span className="welcome-foot-spacer" />
              <button type="button" className="btn welcome-skip" onClick={skipDesign}>
                {t('Пропустить выбор дизайна')}
              </button>
              <button type="button" className="btn btn-primary welcome-next" onClick={finish}>
                {t('Начать')}
                <IconChevronRight size={16} />
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}
