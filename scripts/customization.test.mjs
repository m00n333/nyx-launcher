import { expect, test } from 'bun:test'
import { BUTTON_DEFAULTS, normalizeAppearance } from '../src/appearance'
import { parseThemeFile, serializeTheme } from '../src/screens/appearance/themeFile'
import { CatalogCache, catalogSearch, cfFiles } from '../src/screens/CatalogSwitch'

test('legacy themes inherit controls and keep their original style', () => {
  const theme = parseThemeFile(JSON.stringify({ format: 'nodra-theme', version: 1, appearance: { uiStyle: 'simple', radius: 15 } }))
  expect(theme).toMatchObject({ ...BUTTON_DEFAULTS, uiStyle: 'motion', radius: 15 })
})

test('Material You round-trips with custom controls and preserves the other styles', () => {
  for (const uiStyle of ['standard', 'game', 'motion', 'material']) {
    const a = normalizeAppearance({ uiStyle, skin: 'paper', accent: '#6253ba', playRadius: 9, navRadius: 0 })
    expect(a.uiStyle).toBe(uiStyle)
    expect(parseThemeFile(serializeTheme(a))).toEqual(a)
  }
  expect(normalizeAppearance({ uiStyle: 'unknown' }).uiStyle).toBe('standard')
})

test('custom controls survive theme export and reset independently', () => {
  const a = normalizeAppearance({ skin: 'aurora', navColor: '#102030', playIcon: false, playLook: 'gradient', playHeight: 72, navRadius: 24, playColor: '#123456' })
  expect(parseThemeFile(serializeTheme(a))).toEqual(a)
  expect(normalizeAppearance({ ...a, ...BUTTON_DEFAULTS })).toMatchObject({ skin: 'aurora', ...BUTTON_DEFAULTS })
})

test('a malformed theme cannot inject CSS or hide launch controls', () => {
  expect(normalizeAppearance({ playColor: 'url(remote)', playHeight: 0, navIcon: 900, playLook: 'bad', navRadius: -5 }))
    .toMatchObject({ playColor: null, playHeight: 44, navIcon: 24, playLook: 'orbit', navRadius: 0 })
})

test('CurseForge preserves filters, page offset and numeric file identity', async () => {
  const calls = []
  globalThis.window = { __TAURI_INTERNALS__: { invoke: async (cmd, args) => {
    calls.push([cmd, args])
    return cmd === 'cf_catalog'
      ? [[{ id: 7, name: 'Example', summary: 'Mod', slug: 'example', downloads: 42 }], 101]
      : [{ id: 9, server_pack: true }, { id: 10, loaders: ['NeoForge'], game_versions: ['1.21.4'], release: 2, file_name: 'example.jar' }]
  } } }
  try {
    const result = await catalogSearch('CurseForge', 'abc', 'mod', { gameVersion: '1.21.4', loader: 'neoforge', offset: 20 })
    expect(result.hits[0].project_id).toBe('7')
    expect(result.total_hits).toBe(101)
    expect(calls[0]).toEqual(['cf_catalog', { query: 'abc', kind: 'mod', loader: 'neoforge', gameVersion: '1.21.4', offset: 20, sort: 'relevance' }])
    const files = await cfFiles('7', '1.21.4')
    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({ id: '10', project_id: '7', version_type: 'beta', loaders: ['neoforge'] })
    expect(calls[1]).toEqual(['cf_versions', { modId: 7, gameVersion: '1.21.4' }])
  } finally { delete globalThis.window }
})

test('Modrinth keeps page offsets, merges duplicate requests and separates filters', async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async url => {
    const params = new URL(url).searchParams
    calls.push(params)
    return Response.json({ hits: Array.from({ length: 20 }, () => ({})), total_hits: 81 })
  }
  try {
    const page = offset => catalogSearch('Modrinth', 'test-pages', 'mod', { offset })
    const [first, again] = await Promise.all([page(0), page(0)])
    expect(first).toBe(again)
    expect((await page(20)).total_hits).toBe(81)
    expect(await page(0)).toBe(first)
    await catalogSearch('Modrinth', 'test-pages', 'mod', { offset: 0, loader: 'fabric' })
    expect(calls.map(q => q.get('offset'))).toEqual(['0', '20', '0'])
    expect(calls[2].get('facets')).toContain('fabric')
  } finally { globalThis.fetch = original }
})

test('Modrinth recovers from a failed request and a missing total', async () => {
  const original = globalThis.fetch
  try {
    const request = () => catalogSearch('Modrinth', 'retry-pages', 'modpack', { offset: 20 })
    globalThis.fetch = async () => new Response(null, { status: 503 })
    await expect(request()).rejects.toThrow('503')
    globalThis.fetch = async () => Response.json({ hits: Array.from({ length: 20 }, () => ({})) })
    expect((await request()).total_hits).toBe(41)
  } finally { globalThis.fetch = original }
})

test('winter is opt-in, round-trips and preserves custom colors and backgrounds', () => {
  const legacy = { skin: 'paper', accent: '#aa3355', panelColor: '#ffeedd', bgMode: 'gradient' }
  const original = normalizeAppearance(legacy)
  expect(original.winter).toBe(false)
  expect(normalizeAppearance({ winter: 'true' }).winter).toBe(false)
  const saved = parseThemeFile(serializeTheme({ ...original, winter: true }))
  expect(saved.winter).toBe(true)
  expect(normalizeAppearance({ ...saved, winter: false })).toEqual(original)
})

test('CurseForge reserve is distinct from live results and preserves page 501', async () => {
  const original = globalThis.window
  const calls = []
  globalThis.window = { __TAURI_INTERNALS__: { invoke: async (_, args) => {
    calls.push(args)
    return [[], args.reserve ? 11736 : 10000]
  } } }
  try {
    const page = { sort: 'updated', offset: 10000 }
    await catalogSearch('CurseForge', '', 'modpack', page)
    const result = await catalogSearch('CurseForge', '', 'modpack', { ...page, reserve: true })
    expect(calls).toHaveLength(2)
    expect(calls[0].reserve).toBeUndefined()
    expect(calls[1]).toMatchObject({ reserve: true, offset: 10000, sort: 'updated' })
    expect(result.total_hits).toBe(11736)
  } finally {
    if (original === undefined) delete globalThis.window
    else globalThis.window = original
  }
})

test('catalog cache bounds image payloads, replaces entries and expires without another search', async () => {
  const cache = new CatalogCache(3, 25, 10)
  cache.set('a', 'old', 6)
  cache.set('a', 'new', 3)
  cache.set('b', 'icon', 7)
  expect(cache.get('a')).toBe('new')
  cache.set('c', 'third', 2)
  expect(cache.get('a')).toBeUndefined()
  expect(cache.get('b')).toBe('icon')
  cache.set('d', 'huge', 12)
  expect(cache.get('d')).toBeUndefined()
  await Bun.sleep(60)
  expect(cache.get('b')).toBeUndefined()
  expect(cache.get('c')).toBeUndefined()
})
