import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CatalogIcon, CatalogSwitch, catalogSearch, cfFiles, useCatalogSource } from './CatalogSwitch'
import type { AppCtx } from '../App'
import { supportedContentKinds } from '../contentKinds'
import {
  addLocalFile,
  checkUpdates,
  contentVersions,
  deleteContent,
  errorText,
  formatBytes,
  installVersion,
  kindLabel,
  listContent,
  loaderId,
  invoke,
  type ContentInstall,
  mrVersions,
  pickContentFiles,
  scanContent,
  setContentVersion,
  toggleContent,
  updateAll,
  updateContent,
  type ContentKind,
  type ModFile,
  type MrHit,
  type MrVersion,
  type UpdateInfo,
  type VersionChoice,
} from '../api'
import { CatalogResults, Empty, ErrorBox, Modal, PageHead, Spinner, toast } from '../ui'
import { t } from '../i18n'
import {
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUpload,
} from '../icons'

const KINDS: ContentKind[] = ['mod', 'resourcepack', 'shader', 'datapack']
// A full scan (jar metadata + hash lookup) runs once per build/kind per app session.
const scannedContent = new Set<string>()

export function ContentScreen({
  ctx,
  request,
  onRequestHandled,
}: {
  ctx: AppCtx
  request: { id: number; kind: ContentKind } | null
  onRequestHandled: () => void
}) {
  const profile = ctx.profiles.find((p) => p.name === ctx.activeProfile) || null
  const kinds = useMemo(() => (profile ? supportedContentKinds(profile) : KINDS), [profile])
  const [selectedKind, setKind] = useState<ContentKind>(() =>
    request && kinds.includes(request.kind) ? request.kind : (kinds[0] || 'mod'),
  )
  const kind = kinds.includes(selectedKind) ? selectedKind : (kinds[0] || 'mod')
  const [items, setItems] = useState<ModFile[] | null>(null)
  const [updates, setUpdates] = useState<Record<string, UpdateInfo>>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [browserOpen, setBrowserOpen] = useState(false)
  const [versionsFor, setVersionsFor] = useState<ModFile | null>(null)

  const loadSeq = useRef(0)
  const load = useCallback(async () => {
    if (!profile) return
    const seq = ++loadSeq.current
    setErr('')
    setItems(null)
    try {
      const list = await listContent(profile.name, kind)
      if (seq !== loadSeq.current) return
      setItems(list)
      const key = `${profile.name}:${kind}`
      if (!scannedContent.has(key)) {
        try {
          const scanned = await scanContent(profile.name, kind)
          if (seq !== loadSeq.current) return
          setItems(scanned.items)
          scannedContent.add(key)
        } catch {
          // keep the local list; the scan retries next time
        }
      }
    } catch (e) {
      if (seq !== loadSeq.current) return
      setErr(errorText(e))
      setItems([])
    }
  }, [profile, kind])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!request) return
    if (kinds.includes(request.kind)) setKind(request.kind)
    onRequestHandled()
  }, [request?.id])

  const check = async () => {
    if (!profile) return
    setBusy(true)
    try {
      const list = await checkUpdates(profile.name, kind)
      const map: Record<string, UpdateInfo> = {}
      for (const u of list) map[u.file_name] = u
      setUpdates(map)
      toast(list.length ? t('Доступно обновлений: {count}', { count: list.length }) : t('Обновлений нет'), list.length ? 'info' : 'success')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const updateOne = async (name: string) => {
    if (!profile) return
    setBusy(true)
    try {
      await updateContent(profile.name, kind, name)
      toast(t('Обновлено'), 'success')
      await load()
      const rest = { ...updates }
      delete rest[name]
      setUpdates(rest)
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const updateEverything = async () => {
    if (!profile) return
    setBusy(true)
    try {
      const n = await updateAll(profile.name, kind)
      toast(t('Обновлено файлов: {count}', { count: n }), 'success')
      setUpdates({})
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const addFiles = async () => {
    if (!profile) return
    try {
      const paths = await pickContentFiles(kind)
      if (!paths.length) return
      for (const path of paths) {
        try {
          await addLocalFile(profile.name, kind, path)
        } catch (e) {
          toast(errorText(e), 'error')
        }
      }
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const toggle = async (f: ModFile) => {
    if (!profile) return
    try {
      await toggleContent(profile.name, kind, f.name, !f.enabled)
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const remove = async (f: ModFile) => {
    if (!profile) return
    if (!window.confirm(t('Удалить «{name}» из сборки?', { name: f.title || f.name }))) return
    try {
      await deleteContent(profile.name, kind, f.name)
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  if (!profile) {
    return (
      <div className="screen">
        <PageHead title={t('Контент')} />
        <Empty text={t('Сначала создай или выбери сборку на вкладке «Сборки».')} />
      </div>
    )
  }

  return (
    <div className="screen">
      <PageHead
        title={t('Контент')}
        subtitle={<>{t('Сборка: {profile} · Minecraft {version} · {loader}', { profile: profile.name, version: profile.version, loader: loaderId(profile) })}</>}
      >
        <button className="btn btn-primary" onClick={() => setBrowserOpen(true)}>
          <IconPlus size={16} />
          {t('Каталог')}
        </button>
        <button className="btn" onClick={() => void addFiles()}>
          <IconUpload size={16} />
          {t('Добавить файлы')}
        </button>
        <button className="btn" disabled={busy} onClick={() => void check()}>
          <IconRefresh size={16} />
          {t('Проверить обновления')}
        </button>
        <button className="btn" disabled={busy || Object.keys(updates).length === 0} onClick={() => void updateEverything()}>
          {t('Обновить всё')}
        </button>
      </PageHead>

      <div className="tabs" role="tablist" aria-label={t('Тип контента')}>
        {kinds.map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={kind === k}
            className={`tab${kind === k ? ' active' : ''}`}
            onClick={() => setKind(k)}
          >
            {t(kindLabel[k])}
          </button>
        ))}
      </div>

      {kinds.length < KINDS.length && (
        <p className="section-hint">
          {t('Загрузчик {loader} поддерживает: {kinds}.', { loader: loaderId(profile), kinds: kinds.map((k) => t(kindLabel[k]).toLowerCase()).join(', ') })}
          {!kinds.includes('mod') && ` ${t('Моды и шейдеры появятся после выбора Fabric, Quilt, Forge или NeoForge.')}`}
          {kinds.includes('mod') && !kinds.includes('shader') && ` ${t('Шейдеры требуют Fabric, Quilt, Forge или NeoForge.')}`}
        </p>
      )}

      <ErrorBox text={err} />

      {items === null ? (
        <div className="row gap"><Spinner /> {t('Загрузка списка…')}</div>
      ) : items.length === 0 ? (
        <Empty text={t('В этой сборке нет файлов в разделе «{kind}». Установи что-нибудь из Modrinth / CurseForge или добавь файл с диска.', { kind: t(kindLabel[kind]) })} />
      ) : (
        <div className="list">
          {items.map((f) => {
            const upd = updates[f.name]
            return (
              <div className={`list-item ${f.enabled ? '' : 'disabled'}`} key={f.name}>
                <div className="list-icon">
                  <CatalogIcon key={f.icon_url} url={f.icon_url}><span>{t(kindLabel[kind])[0]}</span></CatalogIcon>
                </div>
                <div className="list-main">
                  <div className="list-title">
                    {f.title || f.name}
                    {f.version_number && <span className="badge">{f.version_number}</span>}
                    {!f.enabled && <span className="badge badge-warn">{t('выключен')}</span>}
                    {upd && <span className="badge badge-accent">{t('есть обновление {version}', { version: upd.new_version_number })}</span>}
                  </div>
                  <div className="list-sub">
                    {f.description || f.name}
                    <span className="muted"> · {formatBytes(f.size)}{f.author ? ` · ${f.author}` : ''}</span>
                  </div>
                </div>
                <div className="list-actions">
                  {upd && <button className="btn btn-sm" disabled={busy} onClick={() => void updateOne(f.name)}>{t('Обновить')}</button>}
                  {f.project_id && <button className="btn btn-sm" onClick={() => setVersionsFor(f)}>{t('Версии')}</button>}
                  <button className="btn btn-sm" onClick={() => void toggle(f)}>{f.enabled ? t('Выключить') : t('Включить')}</button>
                  <button className="btn btn-sm btn-ghost btn-icon" title={t('Удалить')} aria-label={t('Удалить')} onClick={() => void remove(f)}>
                    <IconTrash size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {browserOpen && <ContentBrowser ctx={ctx} kind={kind} onClose={() => setBrowserOpen(false)} onInstalled={() => void load()} />}
      {versionsFor && (
        <ContentVersionsModal
          profile={profile.name}
          kind={kind}
          file={versionsFor}
          onClose={() => setVersionsFor(null)}
          onChanged={() => void load()}
        />
      )}
    </div>
  )
}

function ContentBrowser({ ctx, kind, onClose, onInstalled }: { ctx: AppCtx; kind: ContentKind; onClose: () => void; onInstalled: () => void }) {
  const profile = ctx.profiles.find((p) => p.name === ctx.activeProfile)
  const [query, setQuery] = useState('')
  const [fitVersion, setFitVersion] = useState(true)
  const [fitLoader, setFitLoader] = useState(true)
  const [sort, setSort] = useState('relevance')
  const [hits, setHits] = useState<MrHit[] | null>(null)
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [err, setErr] = useState('')
  const [selected, setSelected] = useState<MrHit | null>(null)
  const [versions, setVersions] = useState<MrVersion[] | null>(null)
  const [allVersions, setAllVersions] = useState<MrVersion[]>([])
  const [busyId, setBusyId] = useState('')
  const seq = useRef(0)
  const submittedQuery = useRef('')
  const [source, setSource] = useCatalogSource()
  const detail = useRef(0)

  const loader = profile ? loaderId(profile) : ''

  const search = useCallback(async (nextOffset = 0, q = query) => {
    if (!profile) return
    const my = ++seq.current
    ++detail.current
    setSelected(null)
    setVersions(null)
    setOffset(nextOffset)
    setTotal(0)
    setErr('')
    setHits(null)
    try {
      const res = await catalogSearch(source, q, kind, {
        gameVersion: fitVersion ? profile.version : undefined,
        loader: fitLoader && kind === 'mod' ? loader : undefined,
        sort,
        offset: nextOffset,
      })
      if (my !== seq.current) return
      submittedQuery.current = q
      setHits(res.hits)
      setTotal(res.total_hits)
      setOffset(nextOffset)
    } catch (e) {
      if (my === seq.current) {
        setErr(errorText(e))
        setHits([])
      }
    }
  }, [profile, query, kind, fitVersion, fitLoader, loader, sort, source])

  useEffect(() => {
    void search(0)
  }, [kind, fitVersion, fitLoader, sort, source, profile?.name])

  const openProject = async (hit: MrHit) => {
    const request = ++detail.current
    setSelected(hit)
    setVersions(null)
    setAllVersions([])
    setErr('')
    if (!profile) return
    try {
      const all = source === 'CurseForge'
        ? await cfFiles(hit.project_id, fitVersion ? profile.version : '')
        : await mrVersions(hit.project_id)
      if (request !== detail.current) return
      setAllVersions(all)
      const filtered = all.filter((v) => {
        const okVer = !fitVersion || v.game_versions.includes(profile.version)
        const okLoader = !fitLoader || kind !== 'mod' || loader === 'vanilla' || v.loaders.includes(loader)
        return okVer && okLoader
      })
      setVersions(filtered)
    } catch (e) {
      if (request !== detail.current) return
      setErr(errorText(e))
      setVersions([])
    }
  }

  const install = async (hit: MrHit, v: MrVersion, allowMismatch = false) => {
    if (!profile) return
    setBusyId(v.id)
    setErr('')
    try {
      const res = source === 'CurseForge'
        ? await invoke<ContentInstall>('cf_add', { modId: Number(hit.project_id), fileId: Number(v.id), profile: profile.name, kind, allowMismatch })
        : await installVersion(hit.project_id, v.id, profile.name, kind, allowMismatch)
      if (res.mismatch) {
        if (window.confirm(t('{details}\n\nУстановить всё равно?', { details: res.mismatch }))) {
          setBusyId('')
          await install(hit, v, true)
          return
        }
        setBusyId('')
        return
      }
      const target = res.file || hit.title
      toast(
        res.warning
          ? t('Установлено: {file}\n{warning}', { file: target, warning: res.warning })
          : t('Установлено: {file}', { file: target }),
        'success',
      )
      onInstalled()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusyId('')
    }
  }

  if (!profile) return null

  return (
    <Modal title={t(kindLabel[kind])} onClose={onClose} wide>
      <CatalogSwitch source={source} disabled={!!busyId} select={next => {
          ++seq.current
          ++detail.current
          setSelected(null)
          setHits(null)
          setSource(next)
          if (sort === 'follows') setSort('relevance')
        }} />
        <div className="browser-bar">
        <div className="search-box">
          <IconSearch size={16} />
          <input
            className="input"
            placeholder={t('Поиск по контенту…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void search(0) }}
          />
        </div>
        <button className="btn btn-primary" onClick={() => void search(0)}>{t('Найти')}</button>
        <select className="input select-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="relevance">{t('По релевантности')}</option>
          <option value="downloads">{t('По скачиваниям')}</option>
          {source === 'Modrinth' && <option value="follows">{t('По подписчикам')}</option>}
          <option value="newest">{t('Новые')}</option>
          <option value="updated">{t('Обновлённые')}</option>
        </select>
        <div className="browser-filters">
          <label className="check"><input type="checkbox" checked={fitVersion} onChange={(e) => setFitVersion(e.target.checked)} /> {t('под {version}', { version: profile.version })}</label>
          {kind === 'mod' && <label className="check"><input type="checkbox" checked={fitLoader} onChange={(e) => setFitLoader(e.target.checked)} /> {t('под {loader}', { loader })}</label>}
        </div>
      </div>
      <ErrorBox text={err} />
      <div className="modrinth-layout">
        <CatalogResults
          offset={offset}
          total={hits?.length === 0 ? 0 : total}
          loading={hits === null}
          onOffset={(next) => void search(next, submittedQuery.current)}
        >
          {hits === null ? (
            <div className="row gap wait-row"><Spinner /> {t('Поиск…')}</div>
          ) : hits.length === 0 ? (
            <Empty text={t('Ничего не найдено')} />
          ) : (
            hits.map((h) => (
              <button
                key={h.project_id}
                className={`mr-hit${selected?.project_id === h.project_id ? ' active' : ''}`}
                onClick={() => void openProject(h)}
              >
                <div className="list-icon"><CatalogIcon key={h.icon_url} url={h.icon_url}><span>{t(kindLabel[kind])[0]}</span></CatalogIcon></div>
                <div className="list-main">
                  <div className="list-title">{h.title}</div>
                  <div className="list-sub">{h.description}</div>
                  <div className="list-sub muted">{h.author && h.author + ' · '}↓ {h.downloads.toLocaleString('ru-RU')}</div>
                </div>
              </button>
            ))
          )}
        </CatalogResults>
        <div className="modrinth-detail">
          {!selected ? (
            <Empty text={t('Выбери проект слева, чтобы увидеть версии')} />
          ) : (
            <>
              <div className="detail-lead">
                <div className="list-icon big"><CatalogIcon key={selected.icon_url} url={selected.icon_url}><span>{t(kindLabel[kind])[0]}</span></CatalogIcon></div>
                <div className="detail-lead-text">
                  <h3>{selected.title}</h3>
                  <div className="list-sub">{selected.description}</div>
                </div>
              </div>
              <div className="detail-badges">
                <span className="badge mono">{t('Подходит: {count}', { count: versions?.length ?? '…' })}</span>
                <span className="badge mono">{t('Всего версий: {count}', { count: allVersions.length })}</span>
              </div>
              {versions === null ? (
                <div className="row gap wait-row"><Spinner /> {t('Загрузка версий…')}</div>
              ) : (
                <VersionPicker
                  hit={selected}
                  versions={versions.length ? versions : allVersions}
                  filtered={versions.length > 0}
                  busyId={busyId}
                  onInstall={(v) => void install(selected, v)}
                />
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}

function VersionPicker({ hit, versions, filtered, busyId, onInstall }: { hit: MrHit; versions: MrVersion[]; filtered: boolean; busyId: string; onInstall: (v: MrVersion) => void }) {
  if (versions.length === 0) return <Empty text={t('У проекта нет версий')} />
  return (
    <div className="versions">
      {!filtered && <div className="notice">{t('Нет версий под выбранную версию/загрузчик — показаны все версии.')}</div>}
      {versions.slice(0, 40).map((v) => (
        <div className="version-row" key={v.id}>
          <div className="list-main">
            <div className="list-title">
              {v.version_number || v.name}
              <span className="badge">{v.version_type}</span>
            </div>
            <div className="list-sub muted">
              {hit.title} · {v.game_versions.slice(0, 6).join(', ')}{v.game_versions.length > 6 ? '…' : ''} · {v.loaders.join(', ')}
            </div>
          </div>
          <button className="btn btn-sm" disabled={!!busyId} onClick={() => onInstall(v)}>
            {busyId === v.id ? <Spinner /> : t('Установить')}
          </button>
        </div>
      ))}
    </div>
  )
}

function ContentVersionsModal({ profile, kind, file, onClose, onChanged }: { profile: string; kind: ContentKind; file: ModFile; onClose: () => void; onChanged: () => void }) {
  const [list, setList] = useState<VersionChoice[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    contentVersions(profile, kind, file.name)
      .then(setList)
      .catch((e) => {
        setErr(errorText(e))
        setList([])
      })
  }, [profile, kind, file.name])
  const pick = async (id: string) => {
    setBusy(true)
    try {
      await setContentVersion(profile, kind, file.name, id)
      toast(t('Версия изменена'), 'success')
      onChanged()
      onClose()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={t('Версии: {name}', { name: file.title || file.name })} onClose={onClose}>
      <ErrorBox text={err} />
      {list === null ? <div className="row gap"><Spinner /> {t('Загрузка…')}</div> : list.length === 0 ? <Empty text={t('Нет доступных версий')} /> : (
        <div className="versions">
          {list.map((v) => (
            <div className="version-row" key={v.id}>
              <div className="list-main">
                <div className="list-title">{v.version_number || v.name || v.id}<span className="badge">{v.type || ''}</span></div>
                <div className="list-sub muted">{v.name || ''}</div>
              </div>
              <button className="btn btn-sm" disabled={busy} onClick={() => void pick(v.id)}>{t('Выбрать')}</button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
