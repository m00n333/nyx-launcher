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

// One expiry timer per cache, only while nonempty. Entries expire even after leaving the catalog.
export class CatalogCache<T> {
  private entries = new Map<string, { value: T; until: number; cost: number }>()
  private used = 0
  private timer?: ReturnType<typeof setTimeout>

  constructor(private limit: number, private ttl: number, private budget = Infinity) {}

  private remove(key: string) {
    this.used -= this.entries.get(key)?.cost ?? 0
    this.entries.delete(key)
  }

  private schedule() {
    const first = this.entries.values().next().value
    if (!first || this.timer !== undefined) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      const now = Date.now()
      for (const [key, entry] of this.entries) if (entry.until <= now) this.remove(key)
      this.schedule()
    }, Math.max(0, first.until - Date.now()))
  }

  get(key: string) {
    const entry = this.entries.get(key)
    return entry && entry.until > Date.now() ? entry.value : undefined
  }

  set(key: string, value: T, cost = 1) {
    this.remove(key)
    if (cost > this.budget) return
    while (this.entries.size && (this.entries.size >= this.limit || this.used + cost > this.budget)) {
      this.remove(this.entries.keys().next().value!)
    }
    this.entries.set(key, { value, until: Date.now() + this.ttl, cost })
    this.used += cost
    this.schedule()
  }
}

const pages = new CatalogCache<MrSearchResult>(12, 30_000)
const searches = new Map<string, Promise<MrSearchResult>>()

type SearchArgs = [query: string, kind: Parameters<typeof mrSearch>[1], opts?: NonNullable<Parameters<typeof mrSearch>[2]> & { reserve?: boolean }]

export async function catalogSearch(source: Source, ...args: SearchArgs): Promise<MrSearchResult> {
  const id = JSON.stringify([source, ...args])
  const cached = pages.get(id)
  if (cached) return cached
  const running = searches.get(id)
  if (running) return running
  const request = loadCatalogPage(source, ...args).then(result => {
    const offset = args[2]?.offset ?? 0
    const end = offset + result.hits.length
    const total = Number(result.total_hits)
    const value = { ...result, total_hits: Number.isFinite(total) && total >= end
      ? total : end + Number(result.hits.length === MODRINTH_PAGE_SIZE) }
    pages.set(id, value)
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
const iconCache = new CatalogCache<string>(48, 120_000, 1536 * 1024)
const pendingIcons = new Map<string, Promise<string | null>>()

// A single observer for the whole catalog. Drop each callback as soon as its
// image enters the prefetch margin or its row is unmounted.
const upcoming = new Map<Element, () => void>()
let observer: IntersectionObserver | undefined

function watchIcon(node: Element, start: () => void) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const begin = upcoming.get(entry.target)
      if (!begin) continue
      observer?.unobserve(entry.target)
      upcoming.delete(entry.target)
      begin()
    }
  }, { rootMargin: '160px' })
  upcoming.set(node, start)
  observer.observe(node)
  return () => {
    if (upcoming.get(node) === start) {
      upcoming.delete(node)
      observer?.unobserve(node)
    }
  }
}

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
      // Local jar icons already contain their bytes. Never send them back over IPC.
      if (url.startsWith('data:image/')) {
        setLoaded({ url, src: url })
        return
      }
      const cached = iconCache.get(url)
      if (cached) {
        setLoaded({ url, src: cached })
        return
      }
      let request = pendingIcons.get(url)
      if (!request) {
        request = invoke<string | null>('catalog_icon', { url })
          .then(data => {
            if (data && data.length <= 96 * 1024) {
              iconCache.set(url, data, data.length)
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
    const stop = watchIcon(node, start)
    return () => { active = false; stop() }
  }, [url])
  if (!url) return children
  return <>
    {!src && children}
    <img ref={anchor} src={src || undefined} alt="" decoding="async"
      style={!src ? { display: 'none' } : undefined}
      onError={() => { if (src) setLoaded({ url, src: src === url ? '' : url }) }} />
  </>
}
