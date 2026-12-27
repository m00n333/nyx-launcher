import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppCtx } from '../App'
import {
  deleteTexture,
  errorText,
  listTextures,
  msProfile,
  msResetSkin,
  msSetCape,
  msUploadSkin,
  saveTexture,
  setLocalSkin,
  setTextureSlim,
  type Account,
  type MsProfile,
  type TextureEntry,
  type TextureKind,
} from '../api'
import { AccountAvatar, Empty, ErrorBox, PageHead, Spinner, toast } from '../ui'
import { invalidateSkinFaces, refreshElyFace } from '../skinFace'
import { IconCheck, IconSkins, IconTrash, IconUpload } from '../icons'
import { t } from '../i18n'

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result || ''))
    r.onerror = () => reject(new Error(t('Не удалось прочитать файл')))
    r.readAsDataURL(file)
  })
}

export function SkinsScreen({ ctx }: { ctx: AppCtx }) {
  const [tab, setTab] = useState<TextureKind>('skins')
  const [skins, setSkins] = useState<TextureEntry[] | null>(null)
  const [capes, setCapes] = useState<TextureEntry[] | null>(null)
  const [err, setErr] = useState('')
  const [appliedSkin, setAppliedSkin] = useState<string | null>(null)
  const [appliedCape, setAppliedCape] = useState<string | null>(null)
  const [slim, setSlim] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const acc = ctx.accounts.find((a) => a.id === ctx.activeAccount) || null
  const msAcc = acc && acc.kind === 'microsoft' ? acc : null

  const load = useCallback(async () => {
    setErr('')
    try {
      const [s, c] = await Promise.all([listTextures('skins'), listTextures('capes')])
      setSkins(s)
      setCapes(c)
    } catch (e) {
      setErr(errorText(e))
      setSkins([])
      setCapes([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const apply = async (skin: TextureEntry | null, cape: TextureEntry | null, nextSlim?: boolean) => {
    setBusy(true)
    try {
      const useSlim = nextSlim ?? (skin ? skin.slim : slim)
      // An empty string removes the locally applied skin/cape; null leaves it as is.
      const payloadSkin = skin ? skin.data : appliedSkin !== null ? '' : null
      const payloadCape = cape ? cape.data : appliedCape !== null ? '' : null
      await setLocalSkin(payloadSkin, payloadCape, useSlim)
      setAppliedSkin(skin ? skin.file : null)
      setAppliedCape(cape ? cape.file : null)
      invalidateSkinFaces()
      if (skin) setSlim(useSlim)
      toast(t(skin || cape ? 'Скин применён локально' : 'Локальный скин сброшен'), 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const onUpload = async (file: File | undefined) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.png')) {
      toast(t('Нужен PNG-файл'), 'error')
      return
    }
    try {
      const data = await readFile(file)
      const name = file.name.replace(/\.png$/i, '')
      if (tab === 'skins') {
        setSkins(await saveTexture('skins', name, data, slim))
        toast(t('Скин добавлен в библиотеку'), 'success')
      } else {
        setCapes(await saveTexture('capes', name, data, false))
        toast(t('Плащ добавлен в библиотеку'), 'success')
      }
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const remove = async (kind: TextureKind, item: TextureEntry) => {
    if (!window.confirm(t('Удалить «{name}» из библиотеки?', { name: item.name }))) return
    try {
      const list = await deleteTexture(kind, item.file)
      if (kind === 'skins') setSkins(list)
      else setCapes(list)
      if (kind === 'skins' && appliedSkin === item.file) {
        await setLocalSkin('', null, false).catch(() => {})
        setAppliedSkin(null)
        invalidateSkinFaces()
      }
      if (kind === 'capes' && appliedCape === item.file) {
        await setLocalSkin(null, '', false).catch(() => {})
        setAppliedCape(null)
      }
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const changeSlim = async (t: TextureEntry) => {
    if (tab !== 'skins') return
    try {
      const list = await setTextureSlim('skins', t.file, !t.slim, true)
      setSkins(list)
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const list = tab === 'skins' ? skins : capes

  return (
    <div className="screen">
      <PageHead
        title={t('Скины')}
        subtitle={t('Локальная библиотека скинов и плащей для оффлайн-аккаунтов и игры с модами')}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/png"
          style={{ display: 'none' }}
          onChange={(e) => void onUpload(e.target.files?.[0])}
        />
        <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>
          <IconUpload size={16} />
          {t(tab === 'skins' ? 'Загрузить скин' : 'Загрузить плащ')}
        </button>
      </PageHead>

      {acc?.kind === 'ely' && <ElySkinPanel key={acc.id} account={acc} />}

      <div className="tabs" role="tablist" aria-label={t('Библиотека')}>
        <button role="tab" aria-selected={tab === 'skins'} className={`tab${tab === 'skins' ? ' active' : ''}`} onClick={() => setTab('skins')}>{t('Скины')}</button>
        <button role="tab" aria-selected={tab === 'capes'} className={`tab${tab === 'capes' ? ' active' : ''}`} onClick={() => setTab('capes')}>{t('Плащи')}</button>
      </div>

      <ErrorBox text={err} />

      <section className="section skin-console">
        <div className="console-head">
          <div>
            <h2>{t('Локальное применение')}</h2>
            <p className="section-hint">{t('Кнопка «Применить» на скине или плаще ниже отправит его в игру для локального и оффлайн-запуска.')}</p>
          </div>
          <div className="console-status">
            {appliedSkin && <span className="badge badge-ok">{t('скин применён')}</span>}
            {appliedCape && <span className="badge badge-ok">{t('плащ применён')}</span>}
          </div>
        </div>
        <div className="console-controls">
          <label className="check">
            <input type="checkbox" checked={slim} onChange={(e) => setSlim(e.target.checked)} /> {t('Тонкая модель (slim)')}
          </label>
          <button className="btn btn-sm" disabled={busy || !appliedSkin} onClick={() => void apply(null, appliedCape ? capes?.find((c) => c.file === appliedCape) || null : null)}>
            {t('Сбросить скин')}
          </button>
        </div>
      </section>

      {list === null ? (
        <div className="row gap"><Spinner /> {t('Загрузка…')}</div>
      ) : list.length === 0 ? (
        <Empty text={t(tab === 'skins' ? 'Библиотека скинов пуста. Загрузи PNG 64×64.' : 'Библиотека плащей пуста. Загрузи PNG 64×32.')} />
      ) : (
        <div className="texture-grid">
          {list.map((item) => (
            <article className={`texture-card${(tab === 'skins' ? appliedSkin : appliedCape) === item.file ? ' selected' : ''}`} key={item.file}>
              <div className="texture-preview">
                <img src={item.data} alt={item.name} />
              </div>
              <div className="texture-info">
                <div className="texture-name" title={item.name}>{item.name}</div>
                {tab === 'skins' && (
                  <button type="button" className="texture-model" onClick={() => void changeSlim(item)} title={t('Переключить модель скина')}>
                    {t(item.slim ? 'Тонкая (slim)' : 'Классическая')}
                  </button>
                )}
              </div>
              <div className="texture-actions">
                <button
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => {
                    if (tab === 'skins') void apply(item, appliedCape ? capes?.find((c) => c.file === appliedCape) || null : null, item.slim)
                    else void apply(appliedSkin ? skins?.find((s) => s.file === appliedSkin) || null : null, item)
                  }}
                >
                  {t('Применить')}
                </button>
                <button className="btn btn-sm btn-ghost btn-icon" title={t('Удалить')} aria-label={t('Удалить')} onClick={() => void remove(tab, item)}>
                  <IconTrash size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {acc?.kind === 'ely' ? null : msAcc ? (
        <MsSkinPanel accountId={msAcc.id} nick={msAcc.nick} />
      ) : (
        <section className="section">
          <div className="ms-skin-locked">
            <div className="list-icon"><IconSkins size={18} /></div>
            <div className="list-main">
              <div className="list-title">{t('Скин для лицензии Microsoft')}</div>
              <div className="list-sub muted">{t('Выбери активным Microsoft-аккаунт, чтобы менять скин и плащ на серверах Mojang.')}</div>
            </div>
            <button className="btn btn-sm" onClick={() => ctx.goto('accounts')}>{t('Аккаунты')}</button>
          </div>
        </section>
      )}
    </div>
  )
}

function ElySkinPanel({ account }: { account: Account }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const refresh = async () => {
    setBusy(true)
    setFailed(false)
    setFailed(!(await refreshElyFace(account)))
    setBusy(false)
  }

  return (
    <section className="section">
      <div className="ms-skin-locked">
        <AccountAvatar account={account} size={48} />
        <div className="list-main">
          <div className="list-title">{account.nick} · Ely.by</div>
          <div className="list-sub muted">{t('Скин берётся из профиля Ely.by. После смены скина на сайте нажми «Обновить».')}</div>
        </div>
        <button className="btn btn-sm" disabled={busy} onClick={() => void refresh()}>
          {busy && <Spinner />}{t('Обновить')}
        </button>
      </div>
      {failed && <ErrorBox text={t('Не удалось получить скин Ely.by. Проверь профиль и повтори попытку.')} />}
    </section>
  )
}

function MsSkinPanel({ accountId, nick }: { accountId: string; nick: string }) {
  const [prof, setProf] = useState<MsProfile | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [slim, setSlim] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setErr('')
    try {
      const p = await msProfile(accountId)
      setProf(p)
      setSlim(Boolean(p.slim))
    } catch (e) {
      setErr(errorText(e))
    }
  }, [accountId])

  useEffect(() => {
    void load()
  }, [load])

  const upload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setErr('')
    try {
      const data = await readFile(file)
      const raw = data.replace(/^data:image\/png;base64,/, '')
      await msUploadSkin(accountId, raw, slim)
      invalidateSkinFaces()
      toast(t('Скин отправлен в Minecraft'), 'success')
      await load()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const resetSkin = async () => {
    if (!window.confirm(t('Сбросить скин на аккаунте Microsoft до стандартного?'))) return
    setBusy(true)
    setErr('')
    try {
      await msResetSkin(accountId)
      invalidateSkinFaces()
      toast(t('Скин сброшен'), 'success')
      await load()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const setCape = async (capeId: string) => {
    setBusy(true)
    setErr('')
    try {
      await msSetCape(accountId, capeId)
      toast(t(capeId ? 'Плащ выбран' : 'Плащ снят'), 'success')
      await load()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="section ms-skin-panel">
      <div className="ms-skin-head">
        <AccountAvatar account={{ id: accountId, nick, kind: 'microsoft' }} size={32} />
        <div>
          <h2>{t('Лицензия Microsoft')}</h2>
          <div className="muted mono">{nick}</div>
        </div>
      </div>
      <ErrorBox text={err} />
      {!prof ? (
        <div className="row gap"><Spinner /> {t('Загрузка профиля…')}</div>
      ) : (
        <div className="row gap wrap">
          {prof.skin && <img className="ms-skin" src={prof.skin} alt="skin" />}
          <div className="form">
            <div className="row gap wrap">
              <label className="check"><input type="checkbox" checked={slim} onChange={(e) => setSlim(e.target.checked)} /> slim</label>
              <input ref={fileRef} type="file" accept="image/png" style={{ display: 'none' }} onChange={(e) => void upload(e.target.files?.[0])} />
              <button className="btn btn-sm" disabled={busy} onClick={() => fileRef.current?.click()}>{t('Загрузить скин')}</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => void resetSkin()}>{t('Сбросить скин')}</button>
            </div>
            <div className="row gap wrap" style={{ marginTop: 10 }}>
              <span className="muted">{t('Плащи:')}</span>
              {prof.capes.length === 0 && <span className="muted">{t('нет доступных плащей')}</span>}
              {prof.capes.map((c) => (
                <button
                  key={c.id}
                  className={`btn btn-sm ${c.active ? 'selected' : ''}`}
                  disabled={busy}
                  onClick={() => void setCape(c.active ? '' : c.id)}
                  title={t(c.active ? 'Нажми, чтобы снять плащ' : 'Надеть плащ')}
                >
                  {c.alias || c.id}
                  {c.active && <IconCheck size={16} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
