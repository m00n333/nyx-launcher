import type { AppCtx } from '../App'
import { Detective } from './Detective'
import { t } from '../i18n'
import { Modal } from '../ui'

export interface CrashReport {
  profile: string
  kind: string
  reason: string
  cause: string
  exit?: string
  culprits: string[]
  actions: { label: string, hint?: string, steps?: string[] }[]
}

export default function CrashDialog({ report, close, ctx, probe }: {ctx: AppCtx, probe: {current: string}, report: CrashReport, close: () => void}) {
  return <Modal title={t('Игра завершилась с ошибкой')} onClose={close}>
    <div className="build-check">
      <strong>{report.profile}</strong>
      <p>{report.reason}</p>
      {!!report.culprits.length && <div className="mono">{report.culprits.join(', ')}</div>}
      <Detective key={report.profile} report={report} ctx={ctx} probe={probe} />
      <h3>{t('Как исправить')}</h3>
      {report.actions.length ? report.actions.map((action, i) => (
        <div className="build-check-issue" key={i}>
          <strong>{action.label}</strong>
          {action.hint && <p>{action.hint}</p>}
          {action.steps && <ol>{action.steps.map((step, n) => <li key={n}>{step}</li>)}</ol>}
        </div>
      )) : <p>{t('Проверь сборку и открой журнал последнего запуска.')}</p>}
      {(report.cause || report.exit) && <details>
        <summary>{t('Подробности')}</summary>
        <code>{report.exit} {report.cause}</code>
      </details>}
      <button className="btn btn-primary" onClick={close}>{t('Закрыть')}</button>
    </div>
  </Modal>
}
