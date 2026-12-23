import { t } from '../../i18n'
import { IconPlay, NyxMark } from '../../icons'

export function AppearancePreview() {
  return (
    <div className="appearance-preview-wrap" aria-hidden="true">
      <div className="appearance-preview">
        <div className="appearance-preview-bg" />
        <div className="appearance-preview-shell">
          <div className="appearance-preview-side">
            <span className="pv-logo">
              <NyxMark size={16} />
            </span>
            <span className="pv-nav active">
              <span className="pv-nav-dot" />
              <span className="pv-nav-label">{t('Сборки')}</span>
            </span>
            <span className="pv-nav">
              <span className="pv-nav-dot" />
              <span className="pv-nav-label">{t('Контент')}</span>
            </span>
            <span className="pv-nav">
              <span className="pv-nav-dot" />
              <span className="pv-nav-label">{t('Миры')}</span>
            </span>
            <span className="pv-account" />
          </div>
          <div className="appearance-preview-main">
            <div className="pv-head">
              <span className="pv-title">{t('Сборки')}</span>
              <span className="pv-btn pv-btn-primary pv-play"><IconPlay size={15} />{t('Играть')}</span>
            </div>
            <div className="pv-cards">
              <div className="pv-card">
                <span className="pv-thumb" />
                <span className="pv-lines">
                  <i />
                  <i />
                </span>
              </div>
              <div className="pv-card">
                <span className="pv-thumb" />
                <span className="pv-lines">
                  <i />
                  <i />
                </span>
              </div>
            </div>
            <div className="pv-row">
              <span className="pv-badge mono">1.21.4</span>
              <span className="pv-rowtext">Fabric</span>
              <span className="pv-chip" />
            </div>
            <div className="pv-row pv-row-selected">
              <span className="pv-dot" />
              <span className="pv-rowtext">NeoForge</span>
              <span className="pv-badge pv-badge-accent">{t('Выбрано')}</span>
            </div>
            <div className="pv-input">
              <span className="pv-placeholder">{t('Поиск по контенту…')}</span>
            </div>
            <div className="pv-form-actions">
              <span className="pv-btn">{t('Отмена')}</span>
              <span className="pv-btn pv-btn-primary">{t('Сохранить')}</span>
            </div>
            <div className="pv-progress">
              <div className="pv-bar">
                <i />
              </div>
              <span className="pv-pct mono">62%</span>
            </div>
          </div>
        </div>
      </div>
      <p className="appearance-preview-caption">{t('Живой предпросмотр: цвета, радиусы, плотность, границы и эффекты')}</p>
    </div>
  )
}
