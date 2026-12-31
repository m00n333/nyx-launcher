import { setCompanionPref, useCompanionPref } from '../companion'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { AppCtx } from '../App'
import {
  appVersion,
  autostartSet,
  autostartState,
  cacheSize,
  clearCache,
  defaultJava,
  detectJava,
  downloadJavaRuntime,
  errorText,
  formatBytes,
  gameDir,
  javaMajors,
  listJavaRuntimes,
  openGameFolder,
  pickGameDir,
  pickJavaPath,
  removeJavaRuntime,
  setDefaultJava,
  setGameDir,
  testJava,
  type JavaInfo,
  type JavaRuntime,
} from '../api'
import { Empty, ErrorBox, Modal, PageHead, Spinner, toast } from '../ui'
import { IconCheck, IconDownload, IconFolder, IconRefresh, IconTrash } from '../icons'
import { AppIconSection } from './AppIconSection'
import { UpdateSection, type LauncherUpdate } from './LauncherUpdate'
import { LanguageSection } from './LanguageSection'
import { t } from '../i18n'

const AppearanceSection = lazy(() =>
  import('./AppearanceSection').then((m) => ({ default: m.AppearanceSection })),
)

export function SettingsScreen({ ctx, update }: { ctx: AppCtx; update: LauncherUpdate }) {
  const [dir, setDir] = useState('')
  const [cache, setCache] = useState<number | null>(null)
  const [version, setVersion] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const enabled = useCompanionPref('enabled') === '1'
  const color = useCompanionPref('color') || 'violet'
  const launch = useCompanionPref('launch')
  const download = useCompanionPref('download')
  const [release, setRelease] = useState(() => localStorage.getItem('adequate.releaseWindow') !== '0')
  const [autostart, setAutostart] = useState(false)
  const [moveOpen, setMoveOpen] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setDir(await gameDir())
      setCache(await cacheSize())
      setVersion(await appVersion())
      setAutostart(await autostartState().catch(() => false))
    } catch (e) {
      setErr(errorText(e))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const changeDir = async () => {
    try {
      const picked = await pickGameDir()
      if (!picked || picked === dir) return
      setMoveOpen(picked)
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const applyDir = async (path: string, move: boolean) => {
    setBusy('dir')
    try {
      const out = await setGameDir(path, move)
      setDir(out)
      toast(t('Папка игры изменена'), 'success')
      setMoveOpen(null)
      await ctx.reloadProfiles()
      void load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  const wipeCache = async () => {
    if (!window.confirm(t('Очистить кэш лаунчера (временные файлы и нативы)? Миры и моды не затрагиваются.'))) return
    setBusy('cache')
    try {
      const freed = await clearCache()
      setCache(await cacheSize())
      toast(t('Освобождено {size}', { size: formatBytes(freed) }), 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="screen screen-narrow">
      <PageHead title={t('Настройки')} subtitle={version ? `Nyx Launcher ${version}` : undefined} />

      {err && <ErrorBox text={err} />}

      <LanguageSection />

      <section className="section settings-panel">
        <h2>Nyx Companion</h2>
        <label className="check-row">
          <input type="checkbox" checked={enabled} onChange={e => setCompanionPref('enabled', e.target.checked ? '1' : '0')} />
          {t('Показывать Никса')}
        </label>
        {enabled && <>
          <p className="section-hint">{t('Перетащи Никса за капюшон. Потяни за стрелку, чтобы изменить размер.')}</p>
          <div className="row gap wrap">
            {[
              ['violet', t('Фиолетовый'), true],
              ['ice', launch ? t('Ледяной') : t('Ледяной · запусти игру'), !!launch],
              ['rose', download ? t('Розовый') : t('Розовый · скачай мод'), !!download],
            ].map(([key, label, unlocked]) => <button key={String(key)} disabled={!unlocked}
              aria-pressed={key === color} className={key === color ? 'btn btn-primary' : 'btn'}
              onClick={() => setCompanionPref('color', String(key))}>{label}</button>)}
          </div>
        </>}
      </section>

      <Suspense fallback={null}>
        <AppearanceSection />
      </Suspense>

      <AppIconSection />

      <UpdateSection update={update} current={version} />

      <section className="section settings-panel">
        <h2>{t('Папка игры')}</h2>
        <p className="section-hint">{t('Сюда скачиваются версии, библиотеки, сборки и миры.')}</p>
        <div className="folder-row">
          <code className="path-box">{dir || '…'}</code>
          <div className="row gap wrap">
            <button className="btn btn-sm" onClick={() => void changeDir()}>{t('Изменить…')}</button>
            <button className="btn btn-sm" onClick={() => void openGameFolder().catch((e) => toast(errorText(e), 'error'))}>
              <IconFolder size={16} />
              {t('Открыть')}
            </button>
          </div>
        </div>
      </section>

      <JavaSection />

      <div className="settings-grid">
        <section className="section">
          <h2>{t('Кэш')}</h2>
          <p className="section-hint">{t('Временные файлы, библиотеки и нативы. Миры и моды не затрагиваются.')}</p>
          <div className="cache-readout">
            <span className="cache-label">{t('Занято')}</span>
            <span className="cache-value mono">{cache === null ? '…' : formatBytes(cache)}</span>
          </div>
          <div className="row gap wrap">
            <button className="btn btn-sm" disabled={busy === 'cache'} onClick={() => void wipeCache()}>
              {busy === 'cache' ? <Spinner /> : <IconTrash size={16} />}
              {t('Очистить кэш')}
            </button>
          </div>
        </section>

        <section className="section">
          <h2>{t('Система')}</h2>
          <label className="check-row">
            <input type="checkbox" checked={release} onChange={e => {
              setRelease(e.target.checked)
              localStorage.setItem('adequate.releaseWindow', e.target.checked ? '1' : '0')
            }} />
            {t('Выгружать интерфейс на время игры')}
          </label>
          <p className="section-hint">{t('Автозапуск приложения вместе с системой.')}</p>
          <label className="check-row">
            <input
              type="checkbox"
              checked={autostart}
              onChange={(e) => {
                const on = e.target.checked
                void autostartSet(on)
                  .then((now) => {
                    setAutostart(now)
                    toast(now ? t('Автозапуск включён') : t('Автозапуск выключен'))
                  })
                  .catch((er) => toast(errorText(er), 'error'))
              }}
            />
            <span>
              <span className="check-title">{t('Запускать лаунчер вместе с системой')}</span>
              <span className="check-hint">{t('При входе в систему лаунчер будет открываться сам.')}</span>
            </span>
          </label>
        </section>
      </div>

      {moveOpen && (
        <Modal title={t('Перенос данных')} onClose={() => setMoveOpen(null)}>
          <div className="form">
            <p>{t('Новая папка:')} <code>{moveOpen}</code></p>
            <p className="muted">{t('Можно перенести существующие сборки, миры и файлы в новую папку, либо просто переключиться на пустую.')}</p>
            <div className="form-actions">
              <button className="btn" onClick={() => setMoveOpen(null)}>{t('Отмена')}</button>
              <button className="btn" disabled={busy === 'dir'} onClick={() => void applyDir(moveOpen, false)}>{t('Без переноса')}</button>
              <button className="btn btn-primary" disabled={busy === 'dir'} onClick={() => void applyDir(moveOpen, true)}>{t('Перенести данные')}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

function JavaSection() {
  const [found, setFound] = useState<JavaInfo[] | null>(null)
  const [def, setDef] = useState<JavaInfo | null>(null)
  const [runtimes, setRuntimes] = useState<JavaRuntime[]>([])
  const [majors, setMajors] = useState<number[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [testResult, setTestResult] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setErr('')
    try {
      const [d, r, m, defJ] = await Promise.all([detectJava(), listJavaRuntimes(), javaMajors(), defaultJava()])
      setFound(d)
      setRuntimes(r)
      setMajors(m)
      setDef(defJ)
    } catch (e) {
      setErr(errorText(e))
      setFound([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const chooseDefault = async (info: JavaInfo) => {
    setBusy('def')
    try {
      await setDefaultJava(info.path)
      setDef(info)
      toast(t('Java по умолчанию: {version}', { version: info.version }), 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  const resetDefault = async () => {
    setBusy('def')
    try {
      await setDefaultJava(null)
      setDef(null)
      toast(t('Java по умолчанию сброшена'))
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  const pick = async () => {
    try {
      const info = await pickJavaPath()
      if (!info) return
      await chooseDefault(info)
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const test = async (path: string) => {
    setBusy('test:' + path)
    try {
      const out = await testJava(path)
      setTestResult((prev) => ({ ...prev, [path]: out }))
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  const download = async (major: number) => {
    setBusy('dl:' + major)
    try {
      const path = await downloadJavaRuntime(major)
      toast(path ? t('Java {major} установлена: {path}', { major, path }) : t('Java {major} установлена', { major }), 'success')
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  const remove = async (major: number) => {
    if (!window.confirm(t('Удалить скачанную Java {major}?', { major }))) return
    setBusy('rm:' + major)
    try {
      await removeJavaRuntime(major)
      toast(t('Java {major} удалена', { major }))
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="section">
      <h2>Java</h2>
      {err && <ErrorBox text={err} />}
      <div className="java-default">
        <div className="list-main">
          <div className="spec-label">{t('Java по умолчанию')}</div>
          <div className="list-title">
            {def ? `Java ${def.version}` : t('Выбирается автоматически под версию Minecraft')}
          </div>
          {def && <div className="list-sub muted mono">{def.path}</div>}
        </div>
        <div className="row gap wrap">
          <button className="btn btn-sm" onClick={() => void pick()}>{t('Выбрать вручную…')}</button>
          <button className="btn btn-sm btn-ghost" disabled={!def || busy === 'def'} onClick={() => void resetDefault()}>{t('Сбросить')}</button>
        </div>
      </div>

      <h3>{t('Найденные в системе')}</h3>
      {found === null ? (
        <div className="row gap"><Spinner /> {t('Поиск Java…')}</div>
      ) : found.length === 0 ? (
        <Empty text={t('Java в системе не найдена — лаунчер скачает нужную версию сам при запуске.')} />
      ) : (
        <div className="list">
          {found.map((j) => (
            <div className="list-item" key={j.path}>
              <div className="list-main">
                <div className="list-title">
                  Java {j.version}
                  {def?.path === j.path && <span className="badge badge-ok">{t('по умолчанию')}</span>}
                </div>
                <div className="list-sub muted">{j.path}</div>
                {testResult[j.path] && <div className="list-sub">{testResult[j.path]}</div>}
              </div>
              <div className="row gap">
                <button className="btn btn-sm" disabled={busy === 'test:' + j.path} onClick={() => void test(j.path)}>
                  {busy === 'test:' + j.path ? <Spinner /> : <IconRefresh size={16} />}
                  {t('Проверить')}
                </button>
                <button className="btn btn-sm" disabled={busy === 'def' || def?.path === j.path} onClick={() => void chooseDefault(j)}>
                  {def?.path === j.path ? t('По умолчанию') : t('Сделать основной')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <h3>{t('Скачанные лаунчером')}</h3>
      <div className="chip-row">
        {majors.map((m) => {
          const installed = runtimes.some((r) => r.major === m)
          return (
            <button
              key={m}
              className={`btn btn-sm ${installed ? 'btn-ghost' : ''}`}
              disabled={installed || busy === 'dl:' + m}
              onClick={() => void download(m)}
              title={installed ? t('Java {major} уже скачана', { major: m }) : t('Скачать Java {major}', { major: m })}
            >
              {busy === 'dl:' + m ? <Spinner /> : installed ? <IconCheck size={16} /> : <IconDownload size={16} />}
              Java {m}
            </button>
          )
        })}
      </div>
      {runtimes.length === 0 ? (
        <div className="muted">{t('Скачанных рантаймов нет.')}</div>
      ) : (
        <div className="list">
          {runtimes.map((r) => (
            <div className="list-item" key={r.major}>
              <div className="list-main">
                <div className="list-title">
                  Java {r.major}
                  {r.in_use && <span className="badge badge-accent">{t('используется сборкой')}</span>}
                </div>
                <div className="list-sub muted">{r.path} · {formatBytes(r.size)}</div>
              </div>
              <div className="row gap">
                <button className="btn btn-sm btn-ghost btn-icon" title={t('Удалить Java')} aria-label={t('Удалить Java')} disabled={r.in_use || busy === 'rm:' + r.major} onClick={() => void remove(r.major)}>
                  <IconTrash size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
