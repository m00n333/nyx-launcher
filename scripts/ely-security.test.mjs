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
