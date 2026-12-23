import { useCallback, useEffect, useState } from 'react'
import type { AppCtx } from '../App'
import {
  backupWorld,
  deleteWorld,
  deleteWorldBackup,
  duplicateWorld,
  errorText,
  exportWorld,
  formatBytes,
  formatDate,
  importWorld,
  listBackups,
  openWorldFolder,
  renameWorld,
  restoreWorldBackup,
  worldDetails,
  type WorldInfo,
} from '../api'
import { Empty, ErrorBox, Field, Modal, PageHead, Spinner, toast } from '../ui'
import { IconFolder, IconRefresh, IconTrash, IconUpload, IconWorlds } from '../icons'
import { t } from '../i18n'

export function WorldsScreen({ ctx }: { ctx: AppCtx }) {
  const profile = ctx.profiles.find((p) => p.name === ctx.activeProfile) || null
  const [worlds, setWorlds] = useState<WorldInfo[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [renameFor, setRenameFor] = useState<WorldInfo | null>(null)
  const [backupsFor, setBackupsFor] = useState<WorldInfo | null>(null)

  const load = useCallback(async () => {
    if (!profile) return
    setErr('')
    setWorlds(null)
    try {
      setWorlds(await worldDetails(profile.name))
    } catch (e) {
      setErr(errorText(e))
      setWorlds([])
    }
  }, [profile])

  useEffect(() => {
    void load()
  }, [load])

  if (!profile) {
    return (
      <div className="screen">
        <PageHead title={t('Миры')} />
        <Empty text={t('Сначала создай или выбери сборку на вкладке «Сборки».')} />
      </div>
    )
  }

  const act = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key)
    try {
      await fn()
      if (okMsg) toast(okMsg, 'success')
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  const doImport = async () => {
    setBusy('import')
    try {
      const w = await importWorld(profile.name)
      toast(t('Импортирован мир «{name}»', { name: w.name }), 'success')
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="screen">
      <PageHead title={t('Миры')} subtitle={t('Сборка: {profile}', { profile: profile.name })}>
        <button className="btn" disabled={busy === 'import'} onClick={() => void doImport()}>
          <IconUpload size={16} />
          {t('Импортировать мир…')}
        </button>
        <button className="btn btn-ghost btn-icon" onClick={() => void load()} title={t('Обновить')} aria-label={t('Обновить')}>
          <IconRefresh size={16} />
        </button>
      </PageHead>

      <ErrorBox text={err} />

      {worlds === null ? (
        <div className="row gap"><Spinner /> {t('Загрузка…')}</div>
      ) : worlds.length === 0 ? (
        <Empty text={t('В этой сборке пока нет миров.')} />
      ) : (
        <div className="world-grid">
          {worlds.map((w) => (
            <article className="world-card" key={w.folder}>
              <div className="world-icon">
                {w.icon ? <img src={w.icon} alt="" /> : <IconWorlds size={20} />}
              </div>
              <div className="world-main">
                <div className="world-head">
                  <h3>{w.name}</h3>
                  <div className="world-line">
                    {w.mode}{w.hardcore ? <> · {t('хардкор')}</> : ''} · {w.difficulty} · {w.version || t('версия неизвестна')}
                  </div>
                </div>
                <div className="world-stats">
                  <span className="world-stat"><span className="world-stat-label">{t('Размер')}</span> <b className="mono">{formatBytes(w.size_bytes)}</b></span>
                  <span className="world-stat"><span className="world-stat-label">{t('Последняя игра')}</span> <b>{formatDate(w.last_played)}</b></span>
                  <span className="world-stat"><span className="world-stat-label">{t('Бэкапы')}</span> <b className="mono">{w.backups}</b></span>
                </div>
                {w.unreadable && <div className="error-box">{t('Мир повреждён или недоступен для чтения')}</div>}
                <div className="world-actions">
                  <button className="btn btn-sm" onClick={() => void openWorldFolder(profile.name, w.folder).catch((e) => toast(errorText(e), 'error'))}>
                    <IconFolder size={16} />
                    {t('Папка')}
                  </button>
                  <button className="btn btn-sm" onClick={() => setRenameFor(w)}>{t('Переименовать')}</button>
                  <button
                    className="btn btn-sm"
                    disabled={busy === 'dup-' + w.folder}
                    onClick={() => void act('dup-' + w.folder, () => duplicateWorld(profile.name, w.folder), t('Мир скопирован'))}
                  >{t('Дублировать')}</button>
                  <button
                    className="btn btn-sm"
                    disabled={busy === 'exp-' + w.folder}
                    onClick={() => void act('exp-' + w.folder, () => exportWorld(profile.name, w.folder), t('Мир экспортирован'))}
                  >{t('Экспорт…')}</button>
                  <button
                    className="btn btn-sm"
                    disabled={busy === 'bak-' + w.folder}
                    onClick={() => void act('bak-' + w.folder, () => backupWorld(profile.name, w.folder), t('Бэкап создан'))}
                  >{t('Бэкап')}</button>
                  <button className="btn btn-sm" onClick={() => setBackupsFor(w)}>{t('Бэкапы ({n})', { n: w.backups })}</button>
                  <button
                    className="btn btn-sm btn-ghost btn-icon world-delete"
                    title={t('Удалить мир')}
                    aria-label={t('Удалить мир')}
                    onClick={() => {
                      if (!window.confirm(t('Удалить мир «{name}» безвозвратно?', { name: w.name }))) return
                      void act('del-' + w.folder, () => deleteWorld(profile.name, w.folder), t('Мир удалён'))
                    }}
                  ><IconTrash size={16} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {renameFor && (
        <RenameWorldModal
          profile={profile.name}
          world={renameFor}
          onClose={() => setRenameFor(null)}
          onDone={() => {
            setRenameFor(null)
            void load()
          }}
        />
      )}
      {backupsFor && (
        <BackupsModal
          profile={profile.name}
          world={backupsFor}
          onClose={() => setBackupsFor(null)}
          onChanged={() => void load()}
        />
      )}
    </div>
  )
}

function RenameWorldModal({ profile, world, onClose, onDone }: { profile: string; world: WorldInfo; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(world.name)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!name.trim()) {
      setErr(t('Имя не может быть пустым'))
      return
    }
    setBusy(true)
    setErr('')
    try {
      await renameWorld(profile, world.folder, name.trim())
      toast(t('Мир переименован'), 'success')
      onDone()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={t('Переименовать мир')} onClose={onClose}>
      <div className="form">
        <Field label={t('Название мира')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <ErrorBox text={err} />
        <div className="form-actions">
          <button className="btn" onClick={onClose}>{t('Отмена')}</button>
          <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{t('Переименовать')}</button>
        </div>
      </div>
    </Modal>
  )
}

function BackupsModal({ profile, world, onClose, onChanged }: { profile: string; world: WorldInfo; onClose: () => void; onChanged: () => void }) {
  const [list, setList] = useState<string[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      setList(await listBackups(profile))
    } catch (e) {
      setErr(errorText(e))
      setList([])
    }
  }, [profile])

  useEffect(() => {
    void load()
  }, [load])

  const restore = async (file: string) => {
    if (!window.confirm(t('Восстановить мир из бэкапа «{file}»? Текущее состояние мира будет заменено.', { file }))) return
    setBusy(file)
    setErr('')
    try {
      await restoreWorldBackup(profile, file)
      toast(t('Мир восстановлен'), 'success')
      onChanged()
      onClose()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy('')
    }
  }

  const remove = async (file: string) => {
    if (!window.confirm(t('Удалить бэкап «{file}»?', { file }))) return
    setBusy(file)
    try {
      await deleteWorldBackup(profile, file)
      await load()
      onChanged()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy('')
    }
  }

  return (
    <Modal title={t('Бэкапы: {name}', { name: world.name })} onClose={onClose} wide>
      <ErrorBox text={err} />
      {list === null ? (
        <div className="row gap"><Spinner /> {t('Загрузка…')}</div>
      ) : list.length === 0 ? (
        <Empty text={t('Бэкапов пока нет. Кнопка «Бэкап» на карточке мира создаст первый.')} />
      ) : (
        <div className="versions">
          {list.map((f) => (
            <div className="version-row" key={f}>
              <div className="list-main">
                <div className="list-title">{f}</div>
              </div>
              <div className="row gap">
                <button className="btn btn-sm" disabled={busy === f} onClick={() => void restore(f)}>{t('Восстановить')}</button>
                <button className="btn btn-sm btn-ghost btn-icon" title={t('Удалить бэкап')} aria-label={t('Удалить бэкап')} disabled={busy === f} onClick={() => void remove(f)}>
                  <IconTrash size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
