import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

const source = path => readFileSync(path, 'utf8')

test('Ely.by uses browser sign-in without a password form or a private client secret', () => {
  const ui = source('src/screens/AccountsScreen.tsx')
  const api = source('src/api.ts')
  const rust = source('src-tauri/src/engine/accounts/ely.rs').split('#[cfg(test)]')[0]
  expect(ui).not.toMatch(/type=["']password|name=["']password|autocomplete=["']one-time-code/i)
  expect(api).toContain("invoke<Account>('ely_login', { attempt, onCode })")
  expect(rust).not.toMatch(/client_secret|auth\/authenticate|"password"|danger_accept_invalid/i)
  expect(rust).toContain('redirect(reqwest::redirect::Policy::none())')
  expect(rust).toContain('show_code(device.user_code)')
  expect(rust).toContain('https://account.ely.by/api/oauth2/v1/revoke')
  expect(rust).not.toMatch(/\b(?:dbg|println|eprintln|trace|debug|info|warn|error)!\(/)
})

test('Ely.by refresh requests only the public face and deduplicates concurrent requests', async () => {
  const { refreshElyFace } = await import('../src/skinFace')
  const original = globalThis.window
  const calls = []
  const account = { kind: 'ely', id: 'ely-' + 'a'.repeat(32), nick: 'Alex' }
  globalThis.window = { __TAURI_INTERNALS__: { invoke: async (cmd, args) => {
    calls.push([cmd, args])
    if (calls.length === 2) throw new Error('offline')
    return 'data:image/png;base64,face'
  } } }
  try {
    expect(await Promise.all([refreshElyFace(account), refreshElyFace(account)])).toEqual([true, true])
    expect(calls).toEqual([['account_face', { accountId: account.id, nick: 'Alex', kind: 'ely' }]])
    expect(await refreshElyFace(account)).toBe(false)
    expect(await refreshElyFace(account)).toBe(true)
    for (const kind of ['microsoft', 'offline']) expect(await refreshElyFace({ ...account, kind })).toBe(false)
    expect(calls.length).toBe(3)
  } finally {
    if (original === undefined) delete globalThis.window
    else globalThis.window = original
  }
})
