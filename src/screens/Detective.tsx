import { useEffect, useRef, useState } from 'react'
import { enabledModCount, errorText, invoke, launchProfile, listContent, onEvent, toggleContent, type Profile } from '../api'
import type { AppCtx } from '../App'
import { isolate, type ModGraph } from '../probe'
import { t } from '../i18n'
import type { CrashReport } from './CrashDialog'

export function Detective({ report, ctx, probe }: {
  report: CrashReport
  ctx: AppCtx
  probe: { current: string }
}) {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    let alive = true
    void enabledModCount(report.profile).then(n => { if (alive) setAvailable(n > 0) }).catch(() => {})
    return () => { alive = false }
  }, [report.profile])
  const [message, setMessage] = useState('')
  const [copy, setCopy] = useState('')
  const [busy, setBusy] = useState(false)
  const [suspects, setSuspects] = useState<string[]>([])
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  async function start() {
    const account = ctx.accounts.find(a => a.id === ctx.activeAccount)
    if (!account || abort.current) return
    const controller = new AbortController()
    abort.current = controller
    const { signal } = controller
    const check = () => { if (signal.aborted) throw new Error(t('Проверка остановлена')) }
    const unsub: (() => void)[] = []
    setBusy(true)
    setMessage(t('Подготовка…'))
    try {
      const [profile, graph] = await invoke<[Profile, ModGraph]>('prepare_mod_probe', { name: report.profile })
      const name = profile.name
      setCopy(name)
      await ctx.reloadProfiles()
      check()
      probe.current = name
      let finish: (result: boolean | Error) => void = () => {}
      const crash = await onEvent<CrashReport>('game-crash', event => {
        if (event.profile !== name) return
        const same = event.kind === report.kind && (report.cause ? event.cause === report.cause : event.reason === report.reason)
        finish(same ? true : new Error(t('В копии другая ошибка. Проверка остановлена.')))
      })
      if (crash) unsub.push(crash)
      const exit = await onEvent<[string, boolean]>('probe-finished', ([profile, clean]) => {
        if (profile === name) finish(clean ? false : new Error(t('Проверка остановлена')))
      })
      if (exit) unsub.push(exit)
      signal.addEventListener('abort', () => finish(new Error(t('Проверка остановлена'))), { once: true })
      const auth = { kind: account.kind, accountId: account.id, uuid: account.uuid, xuid: account.xuid }
      let round = 0
      const result = await isolate(graph, async files => {
        check()
        setMessage(t('Запуск {round} · модов {count}. Если открылось меню, закрой игру для следующей проверки.', { round: ++round, count: files.size }))
        const current = await listContent(name, 'mod')
        const found = new Set(current.map(mod => mod.name))
        if (current.length !== graph.length || graph.some(([file]) => !found.has(file)))
          throw new Error(t('Состав модов изменился. Проверка остановлена.'))
        for (const mod of current) {
          check()
          if (files.has(mod.name) !== mod.enabled) await toggleContent(name, 'mod', mod.name, !mod.enabled)
        }
        check()
        const ended = new Promise<boolean | Error>(resolve => { finish = resolve })
        if (await launchProfile(name, account.nick, 0, auth) !== 'started') throw new Error(t('Проверка остановлена'))
        const outcome = await ended
        check()
        if (outcome instanceof Error) throw outcome
        const actual = (await listContent(name, 'mod')).filter(m => m.enabled)
        if (actual.length !== files.size || actual.some(m => !files.has(m.name))) throw new Error(t('Состав модов изменился. Проверка остановлена.'))
        return outcome
      })
      setSuspects(result ?? [])
      setMessage(result === null ? t('В копии вылет не повторился') : result.length
        ? t('Вылет повторяется с этими модами и их зависимостями') : t('Игра вылетает даже без модов'))
    } catch (e) {
      setMessage(signal.aborted ? t('Проверка остановлена') : errorText(e))
    } finally {
      unsub.forEach(fn => fn())
      probe.current = ''
      abort.current = null
      setBusy(false)
    }
  }
  if (!available) return null
  return <section className="build-check-issue">
    <strong>Nyx Detective</strong>
    <p>{t('Nyx запустит тестовую копию несколько раз, исключая группы модов. Миры не копируются. Копия останется в сборках.')}</p>
    {copy && <strong>{copy}</strong>}
    <p role="status">{message}</p>
    {suspects.map(file => <div className="mono" key={file}>{file}</div>)}
    {busy ? <button className="btn" onClick={() => abort.current?.abort()}>{t('Остановить проверку')}</button>
      : !copy && <button className="btn" disabled={!ctx.activeAccount || !!ctx.running.length} onClick={() => void start()}>{t('Найти конфликт модов')}</button>}
  </section>
}
