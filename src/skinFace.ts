import { useEffect, useState } from 'react'
import { accountFace, hasTauri, type Account } from './api'

type FaceAccount = Pick<Account, 'id' | 'nick' | 'kind'>

const cache = new Map<string, string | null>()
const pending = new Map<string, { gen: number; promise: Promise<string | null> }>()
const listeners = new Set<() => void>()
let version = 0

function keyOf(a: FaceAccount): string {
  return `${a.kind}:${a.id}:${a.nick.toLowerCase()}`
}

/** Drop cached faces and refetch when the worn skin changes. */
export function invalidateSkinFaces() {
  version += 1
  cache.clear()
  pending.clear()
  for (const listener of listeners) listener()
}

function loadFace(account: FaceAccount, refresh = false): Promise<string | null> {
  const key = keyOf(account)
  if (!refresh && cache.has(key)) return Promise.resolve(cache.get(key) ?? null)
  const gen = version
  const inflight = pending.get(key)
  if (inflight && inflight.gen === gen) return inflight.promise
  const promise = (hasTauri()
    ? accountFace(account.id, account.nick, account.kind)
    : Promise.reject(new Error('no tauri'))
  )
    .then((url) => {
      const value = typeof url === 'string' && url ? url : null
      if (gen === version && (value || account.kind !== 'ely')) cache.set(key, value)
      return value
    })
    .catch(() => {
      if (gen === version && account.kind !== 'ely') cache.set(key, null)
      return null
    })
    .finally(() => {
      if (pending.get(key)?.promise === promise) pending.delete(key)
    })
  pending.set(key, { gen, promise })
  return promise
}

/** Update the selected Ely.by profile without clearing other accounts or losing a good face on network failure. */
export async function refreshElyFace(account: FaceAccount): Promise<boolean> {
  if (account.kind !== 'ely') return false
  const gen = version
  const face = await loadFace(account, true)
  if (!face || gen !== version) return false
  for (const listener of listeners) listener()
  return true
}

export function useAccountFace(account: FaceAccount | null | undefined): string | null {
  const [state, setState] = useState<{ key: string; url: string | null }>({ key: '', url: null })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const listener = () => setTick((t) => t + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  const key = account ? keyOf(account) : ''
  const id = account?.id ?? ''
  const nick = account?.nick ?? ''
  const kind = account?.kind ?? ''

  useEffect(() => {
    if (!account) {
      setState({ key: '', url: null })
      return
    }
    const nextKey = keyOf(account)
    if (cache.has(nextKey)) {
      setState({ key: nextKey, url: cache.get(nextKey) ?? null })
      return
    }
    let alive = true
    setState({ key: nextKey, url: null })
    void loadFace(account).then((value) => {
      if (alive) setState({ key: nextKey, url: value })
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, nick, kind, tick])

  return state.key === key ? state.url : null
}
