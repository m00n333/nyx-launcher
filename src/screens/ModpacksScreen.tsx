import { CatalogSort } from './CatalogSort'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CatalogIcon, CatalogSwitch, catalogSearch, cfFiles, useCatalogSource } from './CatalogSwitch'
import type { AppCtx } from '../App'
import {
  errorText,
  installModpackVersion,
  modpackInfo,
  modpackVersions,
  invoke,
  type Profile,
  updateModpack,
  type ModpackVersion,
  type MrHit,
} from '../api'
import { CatalogResults, Empty, ErrorBox, Modal, PageHead, Spinner, toast } from '../ui'
import { t } from '../i18n'
import { IconContent, IconModpacks, IconRefresh, IconSearch } from '../icons'

interface InstalledPack {
  profile: string
  slug: string
  versionId: string
}

export function ModpacksScreen({ ctx }: { ctx: AppCtx }) {
  const [reserve, setReserve] = useState(false)
  const [sort, setSort] = useState('downloads')
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<MrHit[] | null>(null)
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [err, setErr] = useState('')
  const [selected, setSelected] = useState<MrHit | null>(null)
  const [versions, setVersions] = useState<ModpackVersion[] | null>(null)
  const [busyId, setBusyId] = useState('')
  const [installed, setInstalled] = useState<InstalledPack[]>([])
  const [updateFor, setUpdateFor] = useState<InstalledPack | null>(null)
  const seq = useRef(0)
  const submittedQuery = useRef('')
  const [source, setSource] = useCatalogSource()
  const detail = useRef(0)

  const search = useCallback(async (q: string, nextOffset: number) => {
    const my = ++seq.current
    ++detail.current
    setSelected(null)
    setVersions(null)
    setOffset(nextOffset)
    if (nextOffset === 0) setTotal(0)
    setErr('')
    setHits(null)
    try {
      const res = await catalogSearch(source, q, 'modpack', { sort, reserve, offset: nextOffset })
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
  }, [source, sort, reserve])

  useEffect(() => {
    void search(query, 0)
  }, [search])

  const installScan = useRef(0)
  const loadInstalled = useCallback(async () => {
    const scan = ++installScan.current
    const list: InstalledPack[] = []
    for (let i = 0; i < ctx.profiles.length; i += 6) {
      const batch = await Promise.all(ctx.profiles.slice(i, i + 6).map(async p => {
        const info = await modpackInfo(p.name).catch(() => null)
        return info?.slug ? { profile: p.name, slug: info.slug, versionId: info.versionId } : null
      }))
      if (scan !== installScan.current) return
      for (const pack of batch) if (pack) list.push(pack)
    }
    setInstalled(list)
  }, [ctx.profiles])

  useEffect(() => {
    void loadInstalled()
  }, [loadInstalled])

  const openPack = async (hit: MrHit) => {
    const request = ++detail.current
    setSelected(hit)
    setVersions(null)
    setErr('')
    try {
      const list = source === 'CurseForge'
        ? (await cfFiles(hit.project_id)).map(v => ({ id: v.id, name: v.name, date: v.date_published, type: v.version_type }))
        : await modpackVersions(hit.slug)
      if (request === detail.current) setVersions(list)
    } catch (e) {
      if (request !== detail.current) return
      setErr(errorText(e))
      setVersions([])
    }
  }

  const install = async (hit: MrHit, v: ModpackVersion) => {
    setBusyId(v.id)
    setErr('')
    try {
      const prof = source === 'CurseForge'
        ? await invoke<Profile>('cf_add_pack', { modId: Number(hit.project_id), fileId: Number(v.id) })
        : await installModpackVersion(hit.slug, v.id)
      await ctx.reloadProfiles()
      ctx.setActiveProfile(prof.name)
      toast(t('Модпак «{name}» установлен', { name: prof.name }), 'success')
      await loadInstalled()
      ctx.goto('builds')
    } catch (e) {
      setErr(errorText(e))
      toast(errorText(e), 'error')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="screen">
      <PageHead title={t('Модпаки')} subtitle="Modrinth · CurseForge" />

      {installed.length > 0 && (
        <section className="section">
          <div className="section-title-row">
            <h2>{t('Установленные из Modrinth')}</h2>
            <span className="badge mono">{installed.length}</span>
          </div>
          <div className="list">
            {installed.map((p) => (
              <div className="list-item" key={p.profile}>
                <div className="list-icon"><IconModpacks size={18} /></div>
                <div className="list-main">
                  <div className="list-title">{p.profile}</div>
                  <div className="list-sub muted mono">{t('{slug} · версия {version}', { slug: p.slug, version: p.versionId })}</div>
                </div>
                <div className="list-actions">
                  <button className="btn btn-sm" onClick={() => setUpdateFor(p)}>
                    <IconRefresh size={16} />
                    {t('Обновить')}
                  </button>
                  <button className="btn btn-sm" onClick={() => { ctx.setActiveProfile(p.profile); ctx.goto('content') }}>
                    <IconContent size={16} />
                    {t('Контент')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-title-row">
          <h2>{t('Каталог')}</h2>
        </div>
        <CatalogSwitch source={source} disabled={!!busyId} select={next => {
          ++seq.current
          ++detail.current
          setSelected(null)
          setHits(null)
          setReserve(false)
          setSort('downloads')
          setSource(next)
        }} />
        <div className="browser-bar">
          <div className="search-box">
            <IconSearch size={16} />
            <input
              className="input"
              placeholder={t('Поиск модпаков…')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void search(query, 0) }}
            />
          </div>
          <button className="btn btn-primary" onClick={() => void search(query, 0)}>{t('Найти')}</button>
          {source === 'CurseForge' && <>
            <CatalogSort source={source} value={sort} change={setSort} />
            <label className="check">
              <input type="checkbox" checked={reserve} onChange={e => setReserve(e.target.checked)} />
              {t('Резервный каталог')}
            </label>
          </>}
        </div>
        <ErrorBox text={err} />
        <div className="modrinth-layout">
          <CatalogResults
            offset={offset}
            total={total}
            loading={hits === null}
            onOffset={(next) => void search(submittedQuery.current, next)}
          >
            {hits === null ? (
              <div className="row gap wait-row"><Spinner /> {t('Загрузка…')}</div>
            ) : hits.length === 0 ? (
              <Empty text={t('Модпаки не найдены')} />
            ) : (
              hits.map((h) => (
                <button key={h.project_id} className={`mr-hit${selected?.project_id === h.project_id ? ' active' : ''}`} onClick={() => void openPack(h)}>
                  <div className="list-icon"><CatalogIcon key={h.icon_url} url={h.icon_url}><IconModpacks size={18} /></CatalogIcon></div>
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
              <Empty text={t('Выбери модпак слева')} />
            ) : (
              <>
                <div className="detail-lead">
                  <div className="list-icon big"><CatalogIcon key={selected.icon_url} url={selected.icon_url}><IconModpacks size={18} /></CatalogIcon></div>
                  <div className="detail-lead-text">
                    <h3>{selected.title}</h3>
                    <div className="list-sub">{selected.description}</div>
                  </div>
                </div>
                <div className="versions">
                  {versions === null ? (
                    <div className="row gap wait-row"><Spinner /> {t('Загрузка версий…')}</div>
                  ) : versions.length === 0 ? (
                    <Empty text={t('Нет доступных версий')} />
                  ) : (
                    versions.slice(0, 30).map((v) => (
                      <div className="version-row" key={v.id}>
                        <div className="list-main">
                          <div className="list-title">{v.version_number || v.name || v.id}<span className="badge">{v.type || ''}</span></div>
                          <div className="list-sub muted">{v.name || ''}{v.date ? ` · ${v.date.slice(0, 10)}` : ''}</div>
                        </div>
                        <button className="btn btn-sm" disabled={!!busyId} onClick={() => void install(selected, v)}>
                          {busyId === v.id ? <Spinner /> : t('Установить')}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {updateFor && (
        <UpdateModpackModal
          pack={updateFor}
          onClose={() => setUpdateFor(null)}
          onDone={async () => {
            setUpdateFor(null)
            await ctx.reloadProfiles()
            await loadInstalled()
          }}
        />
      )}
    </div>
  )
}

function UpdateModpackModal({ pack, onClose, onDone }: { pack: InstalledPack; onClose: () => void; onDone: () => void }) {
  const [versions, setVersions] = useState<ModpackVersion[] | null>(null)
  const [err, setErr] = useState('')
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    modpackVersions(pack.slug)
      .then(setVersions)
      .catch((e) => {
        setErr(errorText(e))
        setVersions([])
      })
  }, [pack.slug])

  const update = async (v: ModpackVersion) => {
    if (!window.confirm(t('Обновить «{profile}» до версии {version}? Файлы сборки будут обновлены по новой версии модпака.', { profile: pack.profile, version: v.version_number || v.id }))) return
    setBusyId(v.id)
    setErr('')
    try {
      await updateModpack(pack.profile, v.id)
      toast(t('Модпак обновлён'), 'success')
      onDone()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusyId('')
    }
  }

  return (
    <Modal title={t('Обновление: {profile}', { profile: pack.profile })} onClose={onClose} wide>
      <ErrorBox text={err} />
      {versions === null ? <div className="row gap"><Spinner /> {t('Загрузка…')}</div> : versions.length === 0 ? <Empty text={t('Версий не найдено')} /> : (
        <div className="versions">
          {versions.map((v) => (
            <div className="version-row" key={v.id}>
              <div className="list-main">
                <div className="list-title">
                  {v.version_number || v.name || v.id}
                  {v.id === pack.versionId && <span className="badge badge-accent">{t('текущая')}</span>}
                  <span className="badge">{v.type || ''}</span>
                </div>
                <div className="list-sub muted">{v.date ? v.date.slice(0, 10) : ''}</div>
              </div>
              <button className="btn btn-sm" disabled={busyId === v.id || v.id === pack.versionId} onClick={() => void update(v)}>
                {busyId === v.id ? <Spinner /> : t('Установить')}
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
