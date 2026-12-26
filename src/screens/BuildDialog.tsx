import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import type { AppCtx } from '../App'
import { createProfile, errorText, listLoaderVersions, listVersionsTyped, transferExport, transferImport, type LoaderBuild, type McVersion } from '../api'
import { ErrorBox, Field, Modal, Spinner, toast } from '../ui'
import { IconCheck, IconChevronRight, IconDownload, IconFolder, IconUpload } from '../icons'
import { LoaderChoices } from './LoaderChoices'

const channel = (kind: string) => kind === 'release' || kind === 'snapshot' ? kind : 'archive'
const channelName = (kind: string) => kind === 'release' ? t('Релизы') : kind === 'snapshot' ? t('Снапшоты') : t('Архив')

type Props = { ctx: AppCtx; transfer: boolean; selected?: string; onClose: () => void }

export default function BuildDialog(props: Props) {
  return props.transfer ? <Transfer {...props} /> : <CreateBuildModal {...props} />
}

function Transfer({ ctx, selected, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: 'folder' | 'file' | 'export') {
    setBusy(true)
    setError('')
    try {
      if (action === 'export') {
        if (!selected) return
        await transferExport(selected)
        toast(t('Экспорт завершён'), 'success')
      } else {
        const profile = await transferImport(action === 'folder')
        await ctx.reloadProfiles()
        ctx.setActiveProfile(profile.name)
        toast(t('Сборка «{name}» создана', { name: profile.name }), 'success')
      }
      onClose()
    } catch (e) {
      if (errorText(e) !== 'Отменено') setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={t('Перенос сборок')} onClose={() => { if (!busy) onClose() }}>
      <div className="form">
        <p className="muted">{t('Открывай сборки только из доверенных источников.')}</p>
        <button className="btn" disabled={busy} onClick={() => void run('file')}><IconDownload size={16} />{t('Импорт')} · .mrpack / .zip</button>
        <button className="btn" disabled={busy} onClick={() => void run('folder')}><IconFolder size={16} />{t('Импорт')} · {t('Папка')}</button>
        {selected && <>
          <button className="btn build-export" disabled={busy} onClick={() => void run('export')}><IconUpload size={16} />{t('Экспорт')} · {selected}.mrpack</button>
          <span className="field-hint">{t('В архив входят моды, ресурсы и настройки. Миры сохраняются отдельно.')}</span>
        </>}
        {busy && <Spinner />}
        <ErrorBox text={error} />
      </div>
    </Modal>
  )
}

export function VersionPicker({ label, items, value, change, loading }: {
  label: string; items: { id: string; detail: string }[]; value: string; change: (value: string) => void; loading: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const toggle = useRef<HTMLButtonElement>(null)
  const matches = items.filter(item => item.id.toLowerCase().includes(query.trim().toLowerCase()))
  const close = () => { setOpen(false); setQuery(''); toggle.current?.focus() }
  return (
    <div className="version-picker" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setQuery('') }
    }} onKeyDown={e => {
      if (e.key === 'Escape' && open) { e.stopPropagation(); close() }
      if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault()
        const entries = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input, .version-results button'))
        entries[entries.indexOf(e.target as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
      }
    }}>
      <button className="input version-toggle" aria-label={label + ' ' + value} aria-expanded={open} ref={toggle}
        disabled={loading || !items.length} onClick={() => { setQuery(''); setOpen(!open) }}>
        {loading ? t('Загрузка…') : value || t('Нет доступных версий')}
        <small>{items.find(i => i.id === value)?.detail}</small><IconChevronRight size={16} />
      </button>
      {open && <div className="version-panel">
        <input autoFocus className="input" value={query} aria-label={label} placeholder={t('Поиск по версии')}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === 'Enter' && matches[0]) { change(matches[0].id); close() }
          }} />
        <div className="version-results">
          {matches.map(item => (
            <button key={item.id} aria-pressed={value === item.id} onMouseDown={e => e.preventDefault()}
              onClick={() => { change(item.id); close() }}>
              {item.id}<small>{item.detail}</small>{value === item.id && <IconCheck size={15} />}
            </button>
          ))}
          {!matches.length && <span className="muted">{t('Ничего не найдено')}</span>}
        </div>
      </div>}
    </div>
  )
}

function CreateBuildModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [versions, setVersions] = useState<McVersion[]>([])
  const [versionsErr, setVersionsErr] = useState('')
  const [name, setName] = useState(() => t('Новая сборка'))
  const [filters, setFilters] = useState(['release'])
  const [picked, setPicked] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingLoader, setLoadingLoader] = useState(false)
  const visible = versions.filter(v => filters.includes(channel(v.kind)))
  const version = visible.find(v => v.id === picked)?.id || visible[0]?.id || ''
  const [loader, setLoader] = useState('vanilla')
  const [loaderVersions, setLoaderVersions] = useState<LoaderBuild[]>([])
  const [loaderVersion, setLoaderVersion] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    listVersionsTyped()
      .then((list) => {
        if (!alive) return
        setVersions(list)
        const first = list.find((v) => v.kind === 'release') || list[0]
        if (first) setFilters([channel(first.kind)])
      })
      .catch((e) => alive && setVersionsErr(errorText(e)))
      .finally(() => { if (alive) setLoading(false) })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    setLoaderVersions([])
    setLoaderVersion('')
    setErr('')
    setLoadingLoader(Boolean(version && loader !== 'vanilla'))
    if (!version || loader === 'vanilla') return
    listLoaderVersions(loader, version)
      .then((list) => {
        if (!alive) return
        setLoaderVersions(list)
        const pick = list.find((v) => v.recommended) || list.find((v) => v.stable) || list[0]
        if (pick) setLoaderVersion(pick.version)
      })
      .catch((e) => alive && setErr(errorText(e)))
      .finally(() => { if (alive) setLoadingLoader(false) })
    return () => {
      alive = false
    }
  }, [loader, version])

  const submit = async () => {
    setErr('')
    const n = name.trim()
    if (!n) {
      setErr(t('Введи название сборки'))
      return
    }
    if (!version) {
      setErr(t('Выбери версию Minecraft'))
      return
    }
    setBusy(true)
    try {
      const prof = await createProfile(n, version, loader === 'fabric', loader, null, loader === 'vanilla' ? null : loaderVersion || null)
      await ctx.reloadProfiles()
      ctx.setActiveProfile(prof.name)
      toast(t('Сборка «{name}» создана', { name: prof.name }), 'success')
      onClose()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('Новая сборка')} onClose={onClose}>
      <div className="form">
        <Field label={t('Название')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="field">
          <div className="version-filters">
            <span className="field-label">{t('Версия Minecraft')}</span>
            {['release', 'snapshot', 'archive'].map(kind => (
              <label key={kind}>
                <input type="checkbox" checked={filters.includes(kind)} disabled={loading || (filters.length === 1 && filters[0] === kind)}
                  onChange={e => {
                    const next = e.target.checked ? [...filters, kind] : filters.filter(f => f !== kind)
                    setFilters(next)
                    setPicked(versions.some(v => v.id === version && next.includes(channel(v.kind))) ? version : '')
                  }} />
                {channelName(kind)}
              </label>
            ))}
          </div>
          {versionsErr ? <ErrorBox text={versionsErr} /> :
            <VersionPicker label={t('Версия Minecraft')} value={version} change={setPicked} loading={loading}
              items={visible.map(v => ({ id: v.id, detail: channelName(channel(v.kind)) }))} />}
        </div>
        <LoaderChoices value={loader} change={setLoader} />
        {loader !== 'vanilla' && (
          <div className="field">
            <span className="field-label">{t('Версия загрузчика')}</span>
            <VersionPicker key={loader + version} label={t('Версия загрузчика')} value={loaderVersion}
              change={setLoaderVersion} loading={loadingLoader} items={loaderVersions.map(v => ({
                id: v.version, detail: v.recommended ? t('рекомендуемая') : v.stable ? '' : t('тестовая'),
              }))} />
          </div>
        )}
        <ErrorBox text={err} />
        <div className="form-actions">
          <button className="btn" onClick={onClose}>{t('Отмена')}</button>
          <button className="btn btn-primary" disabled={busy || !version || (loader !== 'vanilla' && !loaderVersion)} onClick={() => void submit()}>{busy ? t('Создаём…') : t('Создать')}</button>
        </div>
      </div>
    </Modal>
  )
}
