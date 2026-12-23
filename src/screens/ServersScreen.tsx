import { useCallback, useEffect, useState } from 'react'
import type { AppCtx } from '../App'
import {
  addServer,
  errorText,
  listServers,
  pingServer,
  removeServer,
  type PingResult,
  type ServerEntry,
} from '../api'
import { Empty, ErrorBox, Field, Modal, PageHead, Spinner, toast } from '../ui'
import { IconPlus, IconRefresh, IconServers, IconTrash } from '../icons'
import { t } from '../i18n'

export function ServersScreen({ ctx }: { ctx: AppCtx }) {
  const profile = ctx.profiles.find((p) => p.name === ctx.activeProfile) || null
  const [servers, setServers] = useState<ServerEntry[] | null>(null)
  const [err, setErr] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [ping, setPing] = useState<Record<string, PingResult>>({})
  const [busyIp, setBusyIp] = useState('')

  const load = useCallback(async () => {
    if (!profile) return
    setErr('')
    try {
      setServers(await listServers(profile.name))
    } catch (e) {
      setErr(errorText(e))
      setServers([])
    }
  }, [profile])

  useEffect(() => {
    void load()
  }, [load])

  if (!profile) {
    return (
      <div className="screen">
        <PageHead title={t('Серверы')} />
        <Empty text={t('Сначала создай или выбери сборку на вкладке «Сборки».')} />
      </div>
    )
  }

  const check = async (s: ServerEntry) => {
    setBusyIp(s.ip)
    try {
      const r = await pingServer(s.ip)
      setPing((prev) => ({ ...prev, [s.ip]: r }))
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusyIp('')
    }
  }

  const remove = async (s: ServerEntry) => {
    if (!window.confirm(t('Удалить сервер «{name}»?', { name: s.name }))) return
    try {
      setServers(await removeServer(profile.name, s.ip))
      toast(t('Сервер удалён'))
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  return (
    <div className="screen">
      <PageHead title={t('Серверы')} subtitle={t('Список серверов сборки {profile} — синхронизируется с меню игры', { profile: profile.name })}>
        <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
          <IconPlus size={16} />
          {t('Добавить сервер')}
        </button>
      </PageHead>

      <ErrorBox text={err} />

      {servers === null ? (
        <div className="row gap"><Spinner /> {t('Загрузка…')}</div>
      ) : servers.length === 0 ? (
        <Empty text={t('Сохранённых серверов нет.')} />
      ) : (
        <div className="list">
          {servers.map((s) => {
            const p = ping[s.ip]
            return (
              <div className="list-item" key={s.ip}>
                <div className="list-icon">{p?.favicon ? <img src={p.favicon} alt="" /> : <IconServers size={18} />}</div>
                <div className="list-main">
                  <div className="list-title">{s.name}</div>
                  <div className="list-sub muted">{s.ip}</div>
                  {p && (
                    <div className="list-sub">
                      <span className="badge badge-ok">{t('{online}/{max} онлайн', { online: p.online, max: p.max })}</span>{' '}
                      <span className="badge">{p.version}</span>{' '}
                      <span className="muted">{t('{ms} мс', { ms: p.ms })}</span>
                      {p.motd && <div className="muted">{p.motd}</div>}
                    </div>
                  )}
                </div>
                <div className="list-actions">
                  <button className="btn btn-sm" disabled={busyIp === s.ip} onClick={() => void check(s)}>
                    {busyIp === s.ip ? <Spinner /> : <IconRefresh size={16} />}
                    {t('Проверить')}
                  </button>
                  <button className="btn btn-sm btn-ghost btn-icon" title={t('Удалить сервер')} aria-label={t('Удалить сервер')} onClick={() => void remove(s)}>
                    <IconTrash size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {addOpen && (
        <AddServerModal
          profile={profile.name}
          onClose={() => setAddOpen(false)}
          onAdded={(list) => {
            setServers(list)
            setAddOpen(false)
          }}
        />
      )}
    </div>
  )
}

function AddServerModal({ profile, onClose, onAdded }: { profile: string; onClose: () => void; onAdded: (list: ServerEntry[]) => void }) {
  const [name, setName] = useState('')
  const [ip, setIp] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setErr('')
    if (!ip.trim()) {
      setErr(t('Укажи адрес сервера'))
      return
    }
    setBusy(true)
    try {
      const list = await addServer(profile, name.trim() || ip.trim(), ip.trim())
      toast(t('Сервер добавлен'), 'success')
      onAdded(list)
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('Новый сервер')} onClose={onClose}>
      <div className="form">
        <Field label={t('Название')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Мой сервер')} autoFocus />
        </Field>
        <Field label={t('Адрес')} hint={t('Например: play.example.com или 192.168.1.10:25565')}>
          <input className="input" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="play.example.com" />
        </Field>
        <ErrorBox text={err} />
        <div className="form-actions">
          <button className="btn" onClick={onClose}>{t('Отмена')}</button>
          <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{t('Добавить')}</button>
        </div>
      </div>
    </Modal>
  )
}
