import { useEffect, useRef, useState, type ReactNode } from 'react'
import { invoke, mrSearch, MODRINTH_PAGE_SIZE, type MrVersion, type MrSearchResult } from '../api'
import { t } from '../i18n'

const key = 'adequate.catalogSource'
export type Source = 'Modrinth' | 'CurseForge'

export function useCatalogSource() {
  const [source, set] = useState<Source>(() => localStorage.getItem(key) === 'CurseForge' ? 'CurseForge' : 'Modrinth')
  return [source, (next: Source) => { localStorage.setItem(key, next); set(next) }] as const
}

export function CatalogSwitch({ source, select, disabled }: { source: Source; select: (s: Source) => void; disabled: boolean }) {
  return <div role="group" aria-label={t('Каталог')} className="catalog-switch">
    {(['Modrinth', 'CurseForge'] as const).map(name => (
      <button type="button" key={name} aria-pressed={source === name} disabled={disabled}
        onClick={() => { if (source !== name) select(name) }}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          {name === 'Modrinth'
            ? <path fill="currentColor" d="M12 1a11 11 0 0 0-9 17.3l3-3A7 7 0 1 1 9 18l-3 3A11 11 0 1 0 12 1M6 12a6 6 0 0 1 11-3l-4 4-2-2-4 4z"/>
            : <path fill="currentColor" d="M1 6h14l2-3h6l-3 8-6 2v3l4 4H5l4-4v-3Q3 12 1 6"/>}
        </svg>{name}
      </button>
    ))}
  </div>
}

interface Project { id: number; slug: string; name: string; summary: string; logo: string; downloads: number }
interface FileInfo { id: number; name: string; game_versions: string[]; loaders: string[]; date: string; release: number; server_pack: boolean; file_name: string }

const pages = new Map<string, { until: number; value: MrSearchResult }>()
const searches = new Map<string, Promise<MrSearchResult>>()

type SearchArgs = [query: string, kind: Parameters<typeof mrSearch>[1], opts?: NonNullable<Parameters<typeof mrSearch>[2]> & { reserve?: boolean }]

export async function catalogSearch(source: Source, ...args: SearchArgs): Promise<MrSearchResult> {
  const id = JSON.stringify([source, ...args])
  const cached = pages.get(id)
  if (cached && cached.until > Date.now()) return cached.value
  const running = searches.get(id)
  if (running) return running
  const request = loadCatalogPage(source, ...args).then(result => {
    const offset = args[2]?.offset ?? 0
    const end = offset + result.hits.length
    const total = Number(result.total_hits)
    const value = { ...result, total_hits: Number.isFinite(total) && total >= end
      ? total : end + Number(result.hits.length === MODRINTH_PAGE_SIZE) }
    if (pages.size >= 12) pages.delete(pages.keys().next().value!)
    pages.set(id, { until: Date.now() + 30_000, value })
    return value
  }).finally(() => searches.delete(id))
  searches.set(id, request)
  return request
}

async function loadCatalogPage(source: Source, ...args: SearchArgs): Promise<MrSearchResult> {
  if (source === 'Modrinth') return mrSearch(...args)
  const [query, kind, opts] = args
  const [hits, total_hits] = await invoke<[Project[], number]>('cf_catalog', {
    query, kind, gameVersion: opts?.gameVersion ?? '', loader: opts?.loader ?? '',
    offset: opts?.offset ?? 0, sort: opts?.sort ?? 'relevance',
    ...(opts?.reserve && kind === 'modpack' ? { reserve: true } : {}),
  })
  return { total_hits, hits: hits.map(h => ({
    project_id: String(h.id), slug: h.slug, title: h.name, description: h.summary,
    downloads: h.downloads, icon_url: h.logo || null,
  })) }
}

export async function cfFiles(project: string, gameVersion = ''): Promise<MrVersion[]> {
  const files = await invoke<FileInfo[]>('cf_versions', { modId: Number(project), gameVersion })
  return files.filter(f => !f.server_pack && f.id > 0).map(f => ({
    id: String(f.id), project_id: project, name: f.name || f.file_name, version_number: '',
    version_type: ['', 'release', 'beta', 'alpha'][f.release] ?? '', date_published: f.date,
    game_versions: f.game_versions, loaders: f.loaders.map(l => l.toLowerCase()), files: [], dependencies: [],
  }))
}


// The list and details may need the same image at the same time.
// A short, bounded cache avoids repeated IPC and disk reads when revisiting a page.
const iconCache = new Map<string, { src: string; until: number }>()
const pendingIcons = new Map<string, Promise<string | null>>()

export function CatalogIcon({ url, children }: { url?: string | null; children: ReactNode }) {
  const anchor = useRef<HTMLImageElement>(null)
  const [loaded, setLoaded] = useState<{ url: string; src: string }>()
  const src = loaded?.url === url ? loaded?.src : undefined
  useEffect(() => {
    const node = anchor.current?.parentElement
    if (!url || !node) return
    let active = true
    const start = () => {
      if (!active) return
      const cached = iconCache.get(url)
      if (cached && cached.until > Date.now()) {
        setLoaded({ url, src: cached.src })
        return
      }
      let request = pendingIcons.get(url)
      if (!request) {
        request = invoke<string | null>('catalog_icon', { url })
          .then(data => {
            if (data && data.length <= 96 * 1024) {
              if (iconCache.size >= 48) iconCache.delete(iconCache.keys().next().value!)
              iconCache.set(url, { src: data, until: Date.now() + 120_000 })
            }
            return data
          })
          .catch(() => null).finally(() => pendingIcons.delete(url))
        pendingIcons.set(url, request)
      }
      void request.then(data => {
        if (active) setLoaded({ url, src: data || url })
      })
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        start()
      }
    }, { rootMargin: '160px' })
    observer.observe(node)
    return () => { active = false; observer.disconnect() }
  }, [url])
  if (!url) return children
  return <>
    {!src && children}
    <img ref={anchor} src={src || undefined} alt="" decoding="async"
      style={!src ? { display: 'none' } : undefined}
      onError={() => { if (src) setLoaded({ url, src: src === url ? '' : url }) }} />
  </>
}
