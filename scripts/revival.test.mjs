import { expect, test } from 'bun:test'
import { boostPlan, boostRelease, boost } from '../src/screens/Boost'
import { normalizeHome } from '../src/screens/HomeWidgets'
import { publicTheme, readGallery } from '../src/screens/appearance/Gallery'
import { DEFAULT_APPEARANCE } from '../src/appearance'
import bundled from '../themes.json'

test('Boost respects the loader and skips disabled mods and conflicting renderers', () => {
  expect(boostPlan('vanilla', [])).toEqual([])
  expect(boostPlan('forge', []).map(m => m.name)).toEqual(['Embeddium', 'FerriteCore', 'ModernFix'])
  expect(boostPlan('fabric', [{ name: 'OptiFine.jar' }, { name: 'renamed.jar', project_id: 'gvQqBUqZ', enabled: false }]).map(m => m.name)).toEqual(['FerriteCore'])
  expect(boostPlan('neoforge', [{ name: 'other.jar', title: 'Embeddium' }, { name: 'ferrite-core-1.jar' }]).map(m => m.name)).toEqual(['Lithium'])
})

test('Boost only uses exact, stable project files, newest first', () => {
  const v = { id: 'a', project_id: 'p', version_type: 'release', loaders: ['fabric'], game_versions: ['1.21'], files: [{}], date_published: '2026-01-03' }
  const rejected = [{ project_id: 'x' }, { version_type: 'beta' }, { loaders: ['forge'] }, { game_versions: ['1.21.1'] }, { files: [] }]
  const choose = list => boostRelease(list, 'p', '1.21', 'fabric')
  expect(choose(rejected.map(patch => ({...v, ...patch})))).toBeUndefined()
  expect(choose([v, {...v, id: 'b', date_published: '2026-02-01'}]).id).toBe('b')
})

test('Boost respects author locks and does not send local profile data to Modrinth', async () => {
  const win = globalThis.window, fetch = globalThis.fetch
  const commands = [], requests = [], writes = []
  let locked = true
  try {
    globalThis.window = { __TAURI_INTERNALS__: { invoke: async (cmd, args) => {
      commands.push(cmd)
      if (cmd === 'check_build') return {locked, issues: []}
      if (cmd === 'list_content') return [{name:'private.jar'}]
      if (cmd === 'install_version') { writes.push(args); return {file: args.project + '.jar'} }
      throw Error(cmd)
    } } }
    globalThis.fetch = async url => {
      requests.push(url)
      const id = new URL(url).pathname.split('/')[3]
      return Response.json([{project_id:id, id:'v', version_type:'release', loaders:['fabric'], game_versions:['1.21'], files:[{}]}])
    }
    const p = {name:'my-private-profile', version:'1.21', loader:'fabric'}
    await boost(p, () => {})
    expect(commands).toEqual(['check_build'])
    locked = false
    await boost(p, () => {})
    expect(writes.length).toBe(3)
    expect(writes.every(w => w.allowMismatch === false)).toBe(true)
    expect(requests.length).toBe(3)
    for (const raw of requests) {
      expect(raw).not.toContain('private')
      expect([...new URL(raw).searchParams.keys()]).toEqual(['game_versions', 'loaders'])
    }
  } finally { globalThis.window = win; globalThis.fetch = fetch }
})

test('Home preserves order and visibility and repairs damaged layout data', () => {
  const home = normalizeHome([{id:'mods',visible:true},{id:'mods'},{id:'bogus'},null,{id:'play',visible:false}])
  expect(home.length).toBe(6)
  expect(home[0].id).toBe('mods')
  expect(home[1].visible).toBe(false)
  expect(normalizeHome(home)).toEqual(home)
  expect(normalizeHome(null).filter(r => r.visible).map(r => r.id)).toEqual(['play','shelf'])
})

test('The gallery strips images and paths, limits entries and validates theme format', () => {
  expect(readGallery(bundled)).toHaveLength(3)
  const exported = publicTheme({...DEFAULT_APPEARANCE, bgMode:'image', image:'data:image/png;base64,AAAA', path:'/private'})
  expect(exported).not.toContain('/private')
  expect(exported).not.toContain('base64')
  expect(JSON.parse(exported).appearance.bgMode).toBe('none')
  for (const bad of [[], [null], Array(201).fill(bundled[0]), [bundled[0], bundled[0]], [{...bundled[0],version:99}],
    [{...bundled[0],appearance:{image:'https://example.org'}}]]) expect(() => readGallery(bad)).toThrow()
})
