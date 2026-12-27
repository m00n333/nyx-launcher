import { useEffect, useRef, useState } from 'react'
import type { AppCtx } from '../App'
import {
  elyLogin,
  elyCancel,
  elyForget,
  errorText,
  msDevicePoll,
  msDeviceStart,
  msSessionCommit,
  msSessionForget,
  msSessionRefresh,
  msSessionValidate,
  openUrl,
  type Account,
} from '../api'
import { refreshElyFace } from '../skinFace'
import { AccountAvatar, Empty, ErrorBox, Field, Modal, PageHead, Spinner, toast } from '../ui'
import { IconExternal, IconLogin, IconMicrosoft, IconPlus, IconRefresh, IconTrash } from '../icons'
import { t } from '../i18n'

const NICK_RE = /^[A-Za-z0-9_]{3,16}$/
const DEFAULT_VERIFY = 'https://www.microsoft.com/link'

function newId(): string {
  return 'acc' + Date.now() + Math.floor(Math.random() * 1000)
}

export function AccountsScreen({ ctx }: { ctx: AppCtx }) {
  const [addOpen, setAddOpen] = useState(false)
  const [elyOpen, setElyOpen] = useState(false)
  const [msOpen, setMsOpen] = useState(false)
  const [busyId, setBusyId] = useState('')
  const currentCtx = useRef(ctx)
  currentCtx.current = ctx

  const select = (id: string) => ctx.setActiveAccount(id)

  const remove = async (a: Account) => {
    if (!window.confirm(t('Удалить аккаунт «{nick}»?', { nick: a.nick }))) return
    let revoked = true
    if (a.kind === 'ely') {
      setBusyId(a.id)
      try {
        revoked = await elyForget(a.id)
      } catch (e) {
        toast(errorText(e), 'error')
        return
      } finally {
        setBusyId('')
      }
    }
    if (a.kind === 'microsoft') {
      try {
        await msSessionForget(a.id)
      } catch {
        /* ignore */
      }
    }
    const current = currentCtx.current
    const rest = current.accounts.filter((x) => x.id !== a.id)
    const nextActive = current.activeAccount === a.id ? (rest[0]?.id || '') : current.activeAccount
    await current.saveAccounts(rest, nextActive)
    if (revoked) toast(t('Аккаунт удалён'))
    else toast(t('Аккаунт удалён с устройства. Проверь доступ Nyx в настройках Ely.by.'), 'error')
  }

  const refresh = async (a: Account) => {
    setBusyId(a.id)
    try {
      const r = await msSessionRefresh(a.id)
      if (r.status === 'ok') {
        const list = ctx.accounts.map((x) =>
          x.id === a.id ? { ...x, nick: r.nick || x.nick, uuid: r.uuid || x.uuid, xuid: r.xuid || x.xuid } : x,
        )
        await ctx.saveAccounts(list)
        toast(t('Сессия обновлена: {nick}', { nick: r.nick || a.nick }), 'success')
      } else if (r.status === 'relogin') {
        toast(t('Сессия истекла — удали аккаунт и войди через Microsoft заново'), 'error')
      } else if (r.status === 'none') {
        toast(t('Сохранённой сессии нет'), 'error')
      } else {
        toast(t('Microsoft временно недоступна, попробуй позже'), 'error')
      }
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusyId('')
    }
  }

  const validate = async (a: Account) => {
    setBusyId(a.id)
    try {
      const r = await msSessionValidate(a.id)
      if (r.status === 'ok') toast(t('Сессия действительна'), 'success')
      else if (r.status === 'expired') toast(t('Сессия истекла'), 'error')
      else if (r.status === 'none') toast(t('Сохранённой сессии нет'), 'error')
      else toast(t('Проверить сессию сейчас нельзя'), 'error')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusyId('')
    }
  }

  const activeAcc = ctx.accounts.find((a) => a.id === ctx.activeAccount) || null

  return (
    <div className="screen">
      <PageHead
        title={t('Аккаунты')}
        subtitle={`Microsoft · Ely.by · ${t('Оффлайн')}`}
      >
        <button className="btn" onClick={() => setAddOpen(true)}>
          <IconPlus size={16} />
          {t('Оффлайн-аккаунт')}
        </button>
        <button className="btn" disabled={Boolean(busyId)} onClick={() => setElyOpen(true)}><IconLogin size={16} />Ely.by</button>
        <button className="btn btn-primary" onClick={() => setMsOpen(true)}>
          <IconMicrosoft size={16} />
          {t('Войти через Microsoft')}
        </button>
      </PageHead>

      {activeAcc && (
        <section className="account-hero" aria-label={t('Активный аккаунт')}>
          <div className="hero-avatar">
            <AccountAvatar account={activeAcc} size={96} />
          </div>
          <div className="hero-main">
            <div className="hero-name">{activeAcc.nick}</div>
            <div className="hero-meta">
              {activeAcc.kind !== 'offline'
                ? (activeAcc.uuid || t('сессия не подтверждена — обнови в списке ниже'))
                : t('Оффлайн-профиль · без проверки лицензии')}
            </div>
          </div>
          <div className="hero-side">
            <span className={`badge ${activeAcc.kind !== 'offline' ? 'badge-accent' : ''}`}>
              {activeAcc.kind === 'microsoft' ? 'Microsoft' : activeAcc.kind === 'ely' ? 'Ely.by' : t('Оффлайн')}
            </span>
            <span className="hero-note">{t('Запускает выбранные сборки')}</span>
          </div>
        </section>
      )}

      {ctx.accounts.length === 0 ? (
        <Empty text={t('Добавь аккаунт в разделе «Аккаунты»')} />
      ) : (
        <div className="list">
          {ctx.accounts.map((a) => (
            <div className={`list-item account-row${ctx.activeAccount === a.id ? ' selected' : ''}`} key={a.id} onClick={() => select(a.id)}>
              <AccountAvatar account={a} size={38} />
              <div className="list-main">
                <div className="list-title">
                  {a.nick}
                  <span className={`badge${a.kind !== 'offline' ? ' badge-accent' : ''}`}>
                    {a.kind === 'microsoft' ? 'Microsoft' : a.kind === 'ely' ? 'Ely.by' : t('Оффлайн')}
                  </span>
                  {ctx.activeAccount === a.id && <span className="badge badge-ok">{t('активный')}</span>}
                </div>
                <div className="list-sub muted mono">
                  {a.kind !== 'offline'
                    ? (a.uuid ? a.uuid : t('Сессия не подтверждена — обнови'))
                    : t('Играет без проверки лицензии')}
                </div>
              </div>
              <div className="list-actions" onClick={(e) => e.stopPropagation()}>
                {a.kind === 'microsoft' && (
                  <>
                    <button className="btn btn-sm" disabled={busyId === a.id} onClick={() => void refresh(a)}>
                      {busyId === a.id ? <Spinner /> : <IconRefresh size={16} />}
                      {t('Обновить')}
                    </button>
                    <button className="btn btn-sm" disabled={busyId === a.id} onClick={() => void validate(a)}>
                      {t('Проверить')}
                    </button>
                  </>
                )}
                <button
                  className="btn btn-sm btn-ghost btn-icon"
                  title={t('Удалить аккаунт')}
                  disabled={Boolean(busyId)}
                  aria-label={t('Удалить аккаунт')}
                  onClick={() => void remove(a)}
                >
                  {a.kind === 'ely' && busyId === a.id ? <Spinner /> : <IconTrash size={16} />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {addOpen && (
        <AddOfflineModal
          ctx={ctx}
          onClose={() => setAddOpen(false)}
        />
      )}
      {elyOpen && <ElyLogin ctx={ctx} close={() => setElyOpen(false)} />}
      {msOpen && (
        <MsLoginModal
          ctx={ctx}
          onClose={() => setMsOpen(false)}
        />
      )}
    </div>
  )
}

function AddOfflineModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [nick, setNick] = useState('')
  const [err, setErr] = useState('')
  const submit = async () => {
    setErr('')
    const n = nick.trim()
    if (!NICK_RE.test(n)) {
      setErr(t('Ник: 3–16 символов, латиница, цифры и подчёркивание'))
      return
    }
    const existing = ctx.accounts.find((a) => a.kind === 'offline' && a.nick.toLowerCase() === n.toLowerCase())
    const acc: Account = existing
      ? existing
      : { id: newId(), nick: n, kind: 'offline' }
    const list = existing ? ctx.accounts : [...ctx.accounts, acc]
    await ctx.saveAccounts(list, acc.id)
    toast(t('Аккаунт «{nick}» выбран', { nick: acc.nick }), 'success')
    onClose()
  }
  return (
    <Modal title={t('Оффлайн-аккаунт')} onClose={onClose}>
      <div className="form">
        <Field label={t('Ник')} hint={t('3–16 символов: A–Z, a–z, 0–9, _')}>
          <input
            className="input"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void submit() }}
            autoFocus
            placeholder="Steve"
          />
        </Field>
        <ErrorBox text={err} />
        <div className="form-actions">
          <button className="btn" onClick={onClose}>{t('Отмена')}</button>
          <button className="btn btn-primary" onClick={() => void submit()}>{t('Добавить')}</button>
        </div>
      </div>
    </Modal>
  )
}

function MsLoginModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [phase, setPhase] = useState<'starting' | 'waiting' | 'success' | 'error'>('starting')
  const [url, setUrl] = useState(DEFAULT_VERIFY)
  const [status, setStatus] = useState(() => t('Открываем браузер…'))
  const [err, setErr] = useState('')
  const [attempt, setAttempt] = useState(0)
  const cancelled = useRef(false)
  const timer = useRef<number | null>(null)
  const ctxRef = useRef(ctx)
  const closeRef = useRef(onClose)
  ctxRef.current = ctx
  closeRef.current = onClose

  useEffect(() => {
    cancelled.current = false
    setPhase('starting')
    setErr('')
    setStatus(t('Открываем браузер…'))
    if (timer.current !== null) window.clearTimeout(timer.current)

    let alive = true
    void (async () => {
      try {
        const init = await msDeviceStart()
        if (!alive || cancelled.current) return
        const verifyUrl = init.verification_uri || DEFAULT_VERIFY
        setUrl(verifyUrl)
        setPhase('waiting')
        setStatus(t('Войди в аккаунт Microsoft в браузере. Лаунчер завершит вход сам.'))
        try {
          await openUrl(verifyUrl)
        } catch {
          /* the button below opens it again */
        }
        const intervalMs = Math.max(1, Number(init.interval) || 2) * 1000
        const deadline = Date.now() + 15 * 60 * 1000
        let failures = 0
        const poll = async () => {
          if (cancelled.current || !alive) return
          if (Date.now() > deadline) {
            setPhase('error')
            setErr(t('Время ожидания истекло — начни вход заново'))
            return
          }
          try {
            const r = await msDevicePoll(init.device_code)
            failures = 0
            if (cancelled.current || !alive) return
            if (r.status === 'pending') {
              timer.current = window.setTimeout(() => void poll(), intervalMs)
              return
            }
            if (r.status !== 'ok' || !r.nick) {
              setPhase('error')
              setErr(`Microsoft: ${r.status}`)
              return
            }
            const nick = r.nick
            const uuid = r.uuid || ''
            const xuid = r.xuid || ''
            const current = ctxRef.current
            const existing = current.accounts.find((a) => a.kind === 'microsoft' && a.uuid && a.uuid === uuid)
            const acc: Account = existing
              ? { ...existing, nick, uuid, xuid }
              : { id: newId(), nick, kind: 'microsoft', uuid, xuid }
            const list = existing
              ? current.accounts.map((x) => (x.id === acc.id ? acc : x))
              : [...current.accounts, acc]
            try {
              await msSessionCommit(init.device_code, acc.id)
            } catch (e) {
              setPhase('error')
              setErr(errorText(e))
              return
            }
            await current.saveAccounts(list, acc.id)
            if (!cancelled.current) {
              setPhase('success')
              setStatus(t('Вход выполнен: {nick}', { nick }))
              toast(t('Лицензия подключена: {nick}', { nick }), 'success')
              closeRef.current()
            }
          } catch (e) {
            if (cancelled.current || !alive) return
            if (++failures <= 5) {
              timer.current = window.setTimeout(() => void poll(), intervalMs)
              return
            }
            setPhase('error')
            setErr(errorText(e))
          }
        }
        timer.current = window.setTimeout(() => void poll(), intervalMs)
      } catch (e) {
        if (!alive || cancelled.current) return
        setPhase('error')
        setErr(errorText(e))
      }
    })()

    return () => {
      alive = false
      cancelled.current = true
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [attempt])

  return (
    <Modal title={t('Вход через Microsoft')} onClose={onClose}>
      <div className="ms-login">
        {phase === 'starting' ? (
          <div className="ms-wait"><Spinner /> {status}</div>
        ) : (
          <>
            <div className="ms-mark"><IconMicrosoft size={24} /></div>
            <p className="ms-lead">
              {t('Войди в аккаунт Microsoft в открывшемся браузере. Пароль вводится только на сайте Microsoft, а лаунчер подхватит вход автоматически — код вводить не нужно.')}
            </p>
            <div className="row gap">
              <button className="btn" onClick={() => void openUrl(url).catch((e) => toast(errorText(e), 'error'))}>
                <IconExternal size={16} />
                {t('Открыть браузер ещё раз')}
              </button>
            </div>
            <div className="ms-url mono" title={url}>{url}</div>
            {phase === 'waiting' && (
              <div className="ms-wait"><Spinner /> {t('Ждём завершения входа…')}</div>
            )}
            {phase === 'success' && <div className="ms-wait">{status}</div>}
          </>
        )}
        <ErrorBox text={err} />
        <div className="form-actions ms-login-actions">
          {phase === 'error' && (
            <button className="btn" onClick={() => setAttempt((a) => a + 1)}>
              <IconLogin size={16} />
              {t('Попробовать снова')}
            </button>
          )}
          <button className="btn" onClick={onClose}>{t('Закрыть')}</button>
        </div>
      </div>
    </Modal>
  )
}

function ElyLogin({ ctx, close }: { ctx: AppCtx; close: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const current = useRef({ ctx, close })
  current.current = { ctx, close }

  useEffect(() => {
    let active = true
    const attempt = crypto.getRandomValues(new Uint32Array(1))[0] || 1
    setCode('')
    setError('')
    // Defer startup so React's development remount cannot open two tabs.
    const timer = window.setTimeout(async () => {
      try {
        const account = await elyLogin(attempt, value => { if (active) setCode(value) })
        if (!active) return
        const app = current.current.ctx
        await app.saveAccounts([...app.accounts.filter(a => a.id !== account.id), account], account.id)
        void refreshElyFace(account)
        if (active) {
          toast(t('Вход выполнен: {nick}', { nick: account.nick }), 'success')
          current.current.close()
        }
      } catch (e) {
        if (active) setError(t(errorText(e)))
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
      void elyCancel(attempt).catch(() => undefined)
    }
  }, [retry])

  return (
    <Modal title="Ely.by" onClose={close}>
      <div className="ms-login">
        {error ? <ErrorBox text={error} /> : code ? (
          <>
            <p className="ms-lead">{t('Сверь код и подтверди вход в Nyx Launcher только на account.ely.by.')}</p>
            <output className="ely-code mono" aria-live="polite">{code}</output>
            <div className="ms-url mono">https://account.ely.by/code</div>
            <div className="ms-wait"><Spinner />{t('Ждём завершения входа…')}</div>
          </>
        ) : <div className="ms-wait"><Spinner />{t('Открываем браузер…')}</div>}
        <div className="form-actions">
          <button className="btn" onClick={close}>{t('Закрыть')}</button>
          {error && <button className="btn btn-primary" onClick={() => setRetry(n => n + 1)}>
            <IconLogin size={16} />{t('Попробовать снова')}
          </button>}
        </div>
      </div>
    </Modal>
  )
}
