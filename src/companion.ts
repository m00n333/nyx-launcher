import { useSyncExternalStore } from 'react'

const prefix = 'adequate.companion.'
export const companionPref = (key: string) => localStorage.getItem(prefix + key)
export function setCompanionPref(key: string, value: string) {
  localStorage.setItem(prefix + key, value)
  window.dispatchEvent(new Event('nyx-companion'))
}
function subscribe(refresh: () => void) {
  window.addEventListener('nyx-companion', refresh)
  return () => window.removeEventListener('nyx-companion', refresh)
}
export function useCompanionPref(key: string) {
  return useSyncExternalStore(subscribe, () => companionPref(key))
}
