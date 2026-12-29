import { useEffect, useRef, useState } from 'react'
import { checkBuild, errorText, loaderId, type BuildCheck, type Profile } from '../api'
import { IconCheck, IconRefresh } from '../icons'
import { t } from '../i18n'
import { ErrorBox, Modal, Spinner } from '../ui'

function reason(kind: BuildCheck['issues'][number]['kind']) {
  switch (kind) {
    case 'game': return t('Версия Minecraft')
    case 'loader': return t('Загрузчик')
    case 'conflict': return t('Конфликт')
    case 'disabled': return t('Отключено или удалено')
    case 'version': return t('Нужна другая версия')
    case 'missing': return t('Не хватает')
  }
}

// Curated packs can supply libraries outside the top-level mod list. Keep uncertain
// findings in the dialog, including missing IDs, without claiming the pack cannot start.
export function launchWarning(report?: BuildCheck) {
  return report?.issues.some(({kind}) => kind === 'game' || kind === 'disabled'
    || (kind === 'missing' && !report.modpack)) ?? false
}

export function useBuildCheck(profile: Profile | null, busy: boolean, account: boolean, installing: boolean) {
  const name = profile?.name
  const loader = profile && loaderId(profile)
  const loaderLabel = loader === 'neoforge' ? 'NeoForge' : loader && loader[0]?.toUpperCase() + loader.slice(1)
  const key = JSON.stringify([name, loader, profile?.version, profile?.loader_version])
  const [state, setState] = useState<{ key: string, report?: BuildCheck, error?: string, repairing?: boolean }>()
  const [opened, setOpened] = useState('')
  const seq = useRef(0)
  const current = state?.key === key ? state : undefined
  const report = current?.report
  const advisory = !!report?.issues.length
  const problem = launchWarning(report)
  const ready = !!report && !advisory && account && !busy && !installing && !current?.repairing
  const open = opened === key && !!name
  const status = installing || current?.repairing ? t('Загрузка…') : current?.error ? t('Проверка не удалась')
    : !report ? t('Проверяем моды…') : problem ? t('Запуску мешают моды') : advisory ? t('Проверьте моды')
      : account ? t('готова к запуску') : t('Нужен аккаунт')

  useEffect(() => {
    setOpened('')
    if (!name || busy || installing) {
      setState(undefined)
      return
    }
    const id = ++seq.current
    const run = async () => {
      if (seq.current !== id) return
      try {
        const result = await checkBuild(name)
        if (seq.current !== id) return
        setState({ key, report: result })
      } catch (e) {
        if (seq.current === id) setState({ key, error: errorText(e) })
      }
    }
    const timer = window.setTimeout(run, 120)
    return () => { window.clearTimeout(timer); seq.current++ }
  }, [name, key, busy, installing])

  const repair = async () => {
    if (!name || busy || installing || current?.repairing) return
    const id = ++seq.current
    setOpened(key)
    setState({ key, report, repairing: true })
    try {
      const result = await checkBuild(name, true)
      if (id === seq.current) setState({ key, report: result })
    } catch (e) {
      if (id === seq.current) setState({ key, error: errorText(e) })
    }
  }
  const close = () => setOpened('')
  const pending = current?.repairing || installing
  const missing = report?.issues.some(i => i.kind === 'missing')
  const button = <button className="tool-btn" title={t('Скачать недостающие зависимости автоматически')} disabled={busy || installing}
    onClick={() => current?.repairing ? setOpened(key) : void repair()}>
    {current?.repairing ? <Spinner /> : <IconCheck size={16} />}
    {t('Проверка сборки')}
  </button>
  const dialog = open && <Modal title={t('Проверка сборки')} onClose={close} footer={<div className="form-actions">
    <button className="btn" onClick={close}>{t('Закрыть')}</button>
    <button className="btn btn-primary" disabled={busy || pending} onClick={() => void repair()}><IconRefresh />{t('Проверить')}</button>
  </div>}>
    <div className="build-check">
      <strong>{name} · {profile?.version} · {loaderLabel}</strong>
      <div role="status" className="build-check-status">
        {pending && <Spinner />}
        {busy ? t('Игра запущена') : pending && missing && !report?.locked ? t('Загружаем зависимости…') : status}
      </div>
      {current?.error && <ErrorBox text={current.error} />}
      {report && <>
        <div>{t('Моды')} · {report.checked}</div>
        {!!report.installed.length && !pending && <div>{t('Установлено: {file}', { file: report.installed.join(', ') })}</div>}
        {missing && report.locked && <div>{t('Автор запретил добавлять моды')}</div>}
        {report.issues.map((issue, i) => <div className="build-check-issue" key={i}>
          <strong>{issue.title}</strong>
          <div>{reason(issue.kind)} · {issue.need}</div>
          {issue.file && <small>{issue.file}</small>}
        </div>)}
        {!pending && !advisory && <div>{t('По данным модов препятствий для запуска нет.')}</div>}
      </>}
    </div>
  </Modal>
  return { button, dialog, ready, problem, status, repairing: current?.repairing }
}
