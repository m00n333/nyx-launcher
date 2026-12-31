import { companionPref, setCompanionPref, useCompanionPref } from './companion'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  invoke,
  accountsLoad,
  accountsSync,
  cancelLaunch,
  errorText,
  frontendReadyCall,
  onEvent,
  gameExitEvent,
  launchProfile,
  launchProgressEvent,
  listProfiles,
  loadProfileSettings,
  runningGames,
  stopGame,
  type Account,
  type ContentKind,
  type InstallJobProgress,
  type LaunchAuth,
  type LaunchProgress,
  type Profile,
} from './api'
import { AccountAvatar, InstallJobsBar, Modal, ProgressBar, Spinner, ToastHost, toast, useInstallJobs } from './ui'
import {
  IconAccounts,
  IconBuilds,
  IconContent,
  IconModpacks,
  IconPlus,
  IconSearch,
  IconServers,
  IconSettings,
  IconSkins,
  IconWorlds,
  NyxMark,
} from './icons'
import type { PaletteItem } from './CommandPalette'
import { BuildIconView, buildIconOf, loadBuildIcons } from './BuildFace'
import { BuildsScreen } from './screens/BuildsScreen'
import { UpdatePrompt, useLauncherUpdate } from './screens/LauncherUpdate'
import { t, useLocale } from './i18n'

type Tab = 'builds' | 'content' | 'modpacks' | 'accounts' | 'skins' | 'worlds' | 'servers' | 'settings'

const NAV: { label: string; items: { id: Tab; label: string; icon: React.ReactNode }[] }[] = [
  {
    label: 'Игра',
    items: [
      { id: 'builds', label: 'Сборки', icon: <IconBuilds /> },
      { id: 'content', label: 'Контент', icon: <IconContent /> },
      { id: 'modpacks', label: 'Модпаки', icon: <IconModpacks /> },
    ],
  },
  {
    label: 'Библиотека',
    items: [
      { id: 'skins', label: 'Скины', icon: <IconSkins /> },
      { id: 'worlds', label: 'Миры', icon: <IconWorlds /> },
      { id: 'servers', label: 'Серверы', icon: <IconServers /> },
    ],
  },
  {
    label: 'Лаунчер',
    items: [
      { id: 'accounts', label: 'Аккаунты', icon: <IconAccounts /> },
      { id: 'settings', label: 'Настройки', icon: <IconSettings /> },
    ],
  },
]

const NAV_NUM: Record<Tab, string> = {
  builds: '01',
  content: '02',
  modpacks: '03',
  skins: '04',
  worlds: '05',
  servers: '06',
  accounts: '07',
  settings: '08',
}

const NAV_HINTS: Record<Tab, string> = {
  builds: 'Версии, загрузчики и запуск · игра',
  content: 'Моды, ресурспаки, шейдеры и датапаки',
  modpacks: 'Модпаки',
  skins: 'Скины и плащи · библиотека',
  worlds: 'Миры и резервные копии · библиотека',
  servers: 'Список серверов сборки · библиотека',
  accounts: 'Microsoft и оффлайн-аккаунты · лаунчер',
  settings: 'Оформление, Java и папка игры · лаунчер',
}

const ACCOUNTS_KEY = 'adequate.accounts'
const ACTIVE_KEY = 'adequate.activeAccount'
const PROFILE_KEY = 'adequate.activeProfile'
const WELCOME_KEY = 'adequate.welcome.v1'

function welcomePending(): boolean {
  try {
    return !localStorage.getItem(WELCOME_KEY)
  } catch {
    return true
  }
}

function loadLocalAccounts(): { accounts: Account[]; active: string } {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    const accounts = raw ? (JSON.parse(raw) as Account[]) : []
    return { accounts: Array.isArray(accounts) ? accounts : [], active: localStorage.getItem(ACTIVE_KEY) || '' }
  } catch {
    return { accounts: [], active: '' }
  }
}

interface LaunchState {
  profile: string
  pct: number
  stage: string
  msg: string
  running: boolean
  error: string
}

export interface AppCtx {
  profiles: Profile[]
  reloadProfiles: () => Promise<void>
  activeProfile: string
  setActiveProfile: (name: string) => void
  accounts: Account[]
  saveAccounts: (list: Account[], active?: string) => Promise<void>
  activeAccount: string
  setActiveAccount: (id: string) => void
  play: (profile: Profile) => Promise<void>
  launch: LaunchState | null
  running: string[]
  stop: (profile?: string) => Promise<void>
  jobs: Record<string, InstallJobProgress>
  goto: (tab: Tab) => void
  openContent: (kind?: ContentKind) => void
}

import type { CrashReport } from './screens/CrashDialog'
const CommandPalette = lazy(() => import('./CommandPalette').then(m => ({ default: m.CommandPalette })))
const WelcomeModal = lazy(() => import('./screens/WelcomeModal').then(m => ({ default: m.WelcomeModal })))
const CrashDialog = lazy(() => import('./screens/CrashDialog'))
const ContentScreen = lazy(() => import('./screens/ContentScreen').then(m => ({ default: m.ContentScreen })))
const ModpacksScreen = lazy(() => import('./screens/ModpacksScreen').then(m => ({ default: m.ModpacksScreen })))
const AccountsScreen = lazy(() => import('./screens/AccountsScreen').then(m => ({ default: m.AccountsScreen })))
const SkinsScreen = lazy(() => import('./screens/SkinsScreen').then(m => ({ default: m.SkinsScreen })))
const WorldsScreen = lazy(() => import('./screens/WorldsScreen').then(m => ({ default: m.WorldsScreen })))
const ServersScreen = lazy(() => import('./screens/ServersScreen').then(m => ({ default: m.ServersScreen })))
const Companion = lazy(() => import('./screens/Companion'))
const SettingsScreen = lazy(() => import('./screens/SettingsScreen').then(m => ({ default: m.SettingsScreen })))

// One delegated handler. The clipping layer exists only during a press and
// never clips button labels, focus rings or flyouts.
function materialPress(event: React.PointerEvent | React.KeyboardEvent) {
  if (document.documentElement.dataset.uiStyle !== 'material') return
  if ('key' in event ? event.repeat || !['Enter', ' '].includes(event.key) : event.button !== 0 || !event.isPrimary) return
  const button = event.target instanceof Element && event.target.closest<HTMLElement>(
    'button:is(.btn, .rail-item, .tab, .segmented-option, .build-card, .tool-btn, .rail-search):enabled',
  )
  if (!button || !button.animate || button.getAttribute('aria-disabled') === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rect = button.getBoundingClientRect()
  const x = 'clientX' in event ? event.clientX - rect.left : rect.width / 2
  const y = 'clientY' in event ? event.clientY - rect.top : rect.height / 2
  const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y))
  const clip = document.createElement('span')
  clip.className = 'material-press'
  clip.setAttribute('aria-hidden', 'true')
  const wave = document.createElement('span')
  wave.style.cssText = `left:${x - radius}px;top:${y - radius}px;width:${radius * 2}px;height:${radius * 2}px`
  clip.append(wave)
  button.append(clip)
  const animation = wave.animate([
    { transform: 'scale(0)', opacity: .2 },
    { transform: 'scale(1)', opacity: 0 },
  ], { duration: 450, easing: 'cubic-bezier(.2,0,0,1)' })
  animation.onfinish = animation.oncancel = () => clip.remove()
}

export default function App() {
  const [tab, setTab] = useState<Tab>('builds')
  const [contentRequest, setContentRequest] = useState<{ id: number; kind: ContentKind } | null>(null)
  const contentSeq = useRef(0)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [activeProfile, setActiveProfileState] = useState<string>(() => localStorage.getItem(PROFILE_KEY) || '')
  const [accounts, setAccounts] = useState<Account[]>([])
  const [activeAccount, setActiveAccountState] = useState<string>('')
  const probe = useRef('')
  const companion = useCompanionPref('enabled') === '1'
  const [crashes, setCrashes] = useState<CrashReport[]>([])
  const [running, setRunning] = useState<string[]>([])
  const [launch, setLaunch] = useState<LaunchState | null>(null)
  const pendingLaunches = useRef(new Set<string>())
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [welcomeOpen, setWelcomeOpen] = useState(welcomePending)
  const locale = useLocale()
  const jobs = useInstallJobs()
  const update = useLauncherUpdate(welcomeOpen || paletteOpen || !!launch || running.length > 0 || Object.keys(jobs).length > 0)

  const finishWelcome = useCallback(() => {
    try {
      localStorage.setItem(WELCOME_KEY, '1')
    } catch {
      // storage disabled — the welcome may return next launch
    }
    setWelcomeOpen(false)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const accountsRef = useRef<Account[]>([])
  const activeAccountRef = useRef('')
  accountsRef.current = accounts
  activeAccountRef.current = activeAccount

  const reloadProfiles = useCallback(async () => {
    try {
      const list = await listProfiles()
      setProfiles(list)
      setActiveProfileState((cur) => {
        if (cur && list.some((p) => p.name === cur)) return cur
        const next = list[0]?.name || ''
        if (next) localStorage.setItem(PROFILE_KEY, next)
        return next
      })
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }, [])

  const setActiveProfile = useCallback((name: string) => {
    setActiveProfileState(name)
    localStorage.setItem(PROFILE_KEY, name)
  }, [])

  const saveAccounts = useCallback(async (list: Account[], active?: string) => {
    const nextActive = active !== undefined ? active : activeAccountRef.current
    setAccounts(list)
    setActiveAccountState(nextActive)
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list))
      localStorage.setItem(ACTIVE_KEY, nextActive)
    } catch {
      /* ignore quota */
    }
    try {
      await accountsSync(list, nextActive)
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }, [])

  const setActiveAccount = useCallback(
    (id: string) => {
      setActiveAccountState(id)
      localStorage.setItem(ACTIVE_KEY, id)
      void accountsSync(accountsRef.current, id).catch(() => {})
    },
    [],
  )

  // Initial load: profiles, accounts (core is the source of truth once it has a book).
  useEffect(() => {
    void reloadProfiles()
    ;(async () => {
      try {
        const book = await accountsLoad()
        if (book && Array.isArray(book.accounts)) {
          const list = book.accounts.map((a) => ({
            id: String(a.id),
            nick: String(a.nick),
            kind: a.kind === 'microsoft' || a.kind === 'ely' ? a.kind : 'offline',
            uuid: typeof a.uuid === 'string' ? a.uuid : undefined,
            xuid: typeof a.xuid === 'string' ? a.xuid : undefined,
          })) as Account[]
          setAccounts(list)
          setActiveAccountState(book.active)
          localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list))
          localStorage.setItem(ACTIVE_KEY, book.active)
          await accountsSync(list, book.active)
        } else {
          const local = loadLocalAccounts()
          setAccounts(local.accounts)
          setActiveAccountState(local.active)
          await accountsSync(local.accounts, local.active)
        }
      } catch {
        const local = loadLocalAccounts()
        setAccounts(local.accounts)
        setActiveAccountState(local.active)
      }
    })()
  }, [reloadProfiles])

  // IPC returns a fresh array on every poll. Keep the shared context stable when nothing changed.
  const runningRequest = useRef(0)
  const refreshRunning = useCallback(() => {
    const id = ++runningRequest.current
    void runningGames().then(next => setRunning(prev =>
      id !== runningRequest.current || (prev.length === next.length && prev.every((name, i) => name === next[i])) ? prev : next
    )).catch(() => {})
  }, [])

  // Launch/exit/visibility events handle idle periods without polling the backend.
  useEffect(() => {
    if (!running.length && !launch?.running) return
    const poll = window.setInterval(() => { if (!document.hidden) refreshRunning() }, 4000)
    return () => window.clearInterval(poll)
  }, [running.length, launch?.running, refreshRunning])

  // Launch events and running games.
  useEffect(() => {
    const unsubs: Array<() => void> = []
    let alive = true
    void launchProgressEvent((p: LaunchProgress) => {
      setLaunch(prev => !prev || (prev.pct === p.pct && prev.stage === p.stage && prev.msg === p.msg)
        ? prev : { ...prev, pct: p.pct, stage: p.stage, msg: p.msg })
    }).then((u) => {
      if (!alive) u?.()
      else if (u) unsubs.push(u)
    })
    void gameExitEvent((profile) => {
      toast(profile ? t('Игра закрыта: {profile}', { profile }) : t('Игра закрыта'))
      setLaunch((prev) => (prev && (!profile || prev.profile === profile) ? null : prev))
      refreshRunning()
    }).then((u) => {
      if (!alive) u?.()
      else if (u) unsubs.push(u)
    })
    // The background process can replay a queued crash immediately on readiness.
    void onEvent<CrashReport>('game-crash', report => {
      if (!alive) return
      setLaunch(prev => prev?.profile === report.profile ? null : prev)
      if (probe.current !== report.profile) setCrashes(prev => [...prev, report])
      refreshRunning()
    }).then(unlisten => {
      if (!alive) return unlisten?.()
      if (unlisten) unsubs.push(unlisten)
      return frontendReadyCall()
    }).catch(() => { if (alive) toast(t('Проверка не удалась'), 'error') })
    const syncFocus = () => {
      document.documentElement.toggleAttribute('data-inactive', !document.hasFocus())
    }
    syncFocus()
    window.addEventListener('focus', syncFocus)
    window.addEventListener('blur', syncFocus)
    const onVisibility = () => { if (!document.hidden) refreshRunning() }
    document.addEventListener('visibilitychange', onVisibility)
    refreshRunning()
    return () => {
      alive = false
      window.removeEventListener('focus', syncFocus)
      window.removeEventListener('blur', syncFocus)
      document.documentElement.removeAttribute('data-inactive')
      document.removeEventListener('visibilitychange', onVisibility)
      for (const u of unsubs) u()
    }
  }, [refreshRunning])

  const play = useCallback(
    async (profile: Profile) => {
      const acc = accounts.find((a) => a.id === activeAccount) || null
      if (acc && acc.kind === 'microsoft' && !acc.uuid) {
        toast(t('У Microsoft-аккаунта нет UUID — обнови сессию в разделе «Аккаунты»'), 'error')
        return
      }
      let nick = 'Player'
      let auth: LaunchAuth = { kind: 'offline' }
      if (acc?.kind === 'microsoft' || acc?.kind === 'ely') {
        nick = acc.nick
        auth = { kind: acc.kind, accountId: acc.id, uuid: acc.uuid, xuid: acc.xuid }
      } else if (acc) {
        nick = acc.nick
        auth = { kind: 'offline', accountId: acc.id }
      } else {
        toast(t('Добавь аккаунт в разделе «Аккаунты»'), 'error')
        return
      }
      // A second click can arrive before profile settings load and the dialog opens.
      if (pendingLaunches.current.has(profile.name)) {
        toast(t('Эта сборка уже запускается'))
        return
      }
      pendingLaunches.current.add(profile.name)
      try {
        const settings = await loadProfileSettings(profile.name).catch(() => null)
        const ram = Number(settings?.ramMb) || 0 // 0 = auto
        const prepMs = 0
        setLaunch({ profile: profile.name, pct: 0, stage: 'prep', msg: t('Подготовка…'), running: true, error: '' })
        const started = performance.now()
        const outcome = await launchProfile(
          profile.name, nick, ram, auth, Math.round(performance.now() - started) + prepMs,
        )
        // Refresh the play/stop action immediately instead of waiting for the next poll.
        refreshRunning()
        if (outcome === 'started') {
          const friend = companionPref('enabled') === '1'
          if (friend) setCompanionPref('launch', '1')
          if (localStorage.getItem('adequate.releaseWindow') !== '0') {
            window.setTimeout(() => {
              void invoke('release_game_window', { profile: profile.name }).catch(e => toast(errorText(e), 'error'))
            }, friend ? 1250 : 150)
          }
          toast(t('Запуск: {profile}', { profile: profile.name }), 'success')
          setLaunch((prev) => (prev ? { ...prev, running: false, pct: 100, msg: t('Игра запущена') } : prev))
        } else if (outcome === 'focused' || outcome === 'running' || outcome === 'starting') {
          toast(t('Игра уже запущена — окно поднято'))
          setLaunch(null)
        }
      } catch (e) {
        const text = errorText(e)
        setLaunch((prev) => (prev ? { ...prev, running: false, error: text } : prev))
        toast(text, 'error')
      } finally {
        pendingLaunches.current.delete(profile.name)
      }
    },
    [accounts, activeAccount, refreshRunning],
  )

  const stop = useCallback(async (profile?: string) => {
    try {
      await stopGame(profile)
      toast(t('Игра остановлена'))
      refreshRunning()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }, [refreshRunning])

  const openContent = useCallback((kind: ContentKind = 'mod') => {
    setContentRequest({ id: ++contentSeq.current, kind })
    setTab('content')
  }, [])

  const ctx = useMemo<AppCtx>(
    () => ({
      profiles,
      reloadProfiles,
      activeProfile,
      setActiveProfile,
      accounts,
      saveAccounts,
      activeAccount,
      setActiveAccount,
      play,
      launch,
      running,
      stop,
      jobs,
      goto: setTab,
      openContent,
    }),
    [profiles, reloadProfiles, activeProfile, setActiveProfile, accounts, saveAccounts, activeAccount, setActiveAccount, play, launch, running, stop, jobs, openContent],
  )

  const activeAcc = accounts.find((a) => a.id === activeAccount) || null

  const paletteItems = useMemo<PaletteItem[]>(() => {
    if (!paletteOpen) return []
    const navItems: PaletteItem[] = NAV.flatMap((group) =>
      group.items.map((item) => {
        const hint = t(NAV_HINTS[item.id])
        const label = t(item.label)
        return {
          id: `nav-${item.id}`,
          group: t(group.label),
          label,
          hint,
          keywords: `${label} ${item.label} ${hint} ${NAV_HINTS[item.id]}`,
          icon: item.icon,
          run: () => setTab(item.id),
        }
      }),
    )
    const icons = loadBuildIcons()
    const buildWord = t('сборка')
    const launchWord = t('запустить')
    const buildsWord = t('Сборки')
    const buildItems: PaletteItem[] = profiles.map((p) => ({
      id: `profile-${p.name}`,
      group: buildsWord,
      label: p.name,
      hint: `${p.version}${p.loader ? ` · ${p.loader}` : ''}`,
      keywords: `${buildWord} ${launchWord} ${buildsWord} сборка запустить ${p.version} ${p.loader || ''}`,
      icon: <BuildIconView icon={buildIconOf(p, icons)} size={24} />,
      run: () => {
        setActiveProfile(p.name)
        setTab('builds')
      },
    }))
    return [...navItems, ...buildItems]
  }, [profiles, setActiveProfile, paletteOpen, locale])

  return (
    <div className="app" data-game-running={running.length || undefined}
      onPointerDownCapture={materialPress} onKeyDownCapture={materialPress}>
      <div className="app-bg" aria-hidden="true"><div className="winter-snow" /></div>
      <aside className="rail">
        <div className="rail-brand">
          <NyxMark size={38} />
          <div className="rail-word">
            <div className="rail-name">Nyx</div>
            <div className="rail-sub">Minecraft launcher</div>
          </div>
        </div>
        <button
          className="rail-search"
          onClick={() => setPaletteOpen(true)}
          title={t('Поиск и команды (Ctrl+K)')}
          aria-label={t('Поиск и команды')}
        >
          <IconSearch size={16} />
          <span className="rail-search-text">{t('Поиск и команды')}</span>
          <kbd className="rail-search-kbd">Ctrl K</kbd>
        </button>
        <nav className="rail-nav" aria-label={t('Разделы лаунчера')}>
          {NAV.map((group) => (
            <div className="rail-group" key={group.label}>
              <div className="rail-label">{t(group.label)}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  className={`rail-item${tab === item.id ? ' active' : ''}`}
                  title={t(item.label)}
                  aria-label={t(item.label)}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <span className="rail-icon">{item.icon}</span>
                  <span className="rail-text">{t(item.label)}</span>
                  <span className="rail-num mono" aria-hidden="true">{NAV_NUM[item.id]}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="rail-foot">
          <div className="rail-foot-label mono">{t('Профиль')}</div>
          {activeAcc ? (
            <button
              className="rail-account"
              onClick={() => setTab('accounts')}
              title={t('Аккаунты: {nick}', { nick: activeAcc.nick })}
              aria-label={t('Аккаунты: {nick}', { nick: activeAcc.nick })}
            >
              <span className="rail-avatar">
                <AccountAvatar account={activeAcc} size={36} />
              </span>
              <span className="rail-account-main">
                <span className="rail-account-name">{activeAcc.nick}</span>
                <span className="rail-account-kind">
                  {activeAcc.kind === 'microsoft' ? 'Microsoft' : activeAcc.kind === 'ely' ? 'Ely.by' : t('Оффлайн')}
                </span>
              </span>
            </button>
          ) : (
            <button
              className="rail-add"
              onClick={() => setTab('accounts')}
              title={t('Добавить аккаунт')}
              aria-label={t('Добавить аккаунт')}
            >
              <span className="rail-add-icon"><IconPlus size={16} /></span>
              <span className="rail-add-text">{t('Добавить аккаунт')}</span>
            </button>
          )}
        </div>
      </aside>
      <main className="workspace" key={tab}>
        <div className="workspace-view">
          {tab === 'builds' && <BuildsScreen ctx={ctx} />}
          <Suspense fallback={<Spinner />}>
            {tab === 'content' && (
              <ContentScreen
                ctx={ctx}
                request={contentRequest}
                onRequestHandled={() => setContentRequest(null)}
              />
            )}
            {tab === 'modpacks' && <ModpacksScreen ctx={ctx} />}
            {tab === 'accounts' && <AccountsScreen ctx={ctx} />}
            {tab === 'skins' && <SkinsScreen ctx={ctx} />}
            {tab === 'worlds' && <WorldsScreen ctx={ctx} />}
            {tab === 'servers' && <ServersScreen ctx={ctx} />}
            {tab === 'settings' && <SettingsScreen ctx={ctx} update={update} />}
          </Suspense>
        </div>
      </main>
      {paletteOpen && <Suspense fallback={<Spinner />}>
        <CommandPalette open items={paletteItems} onClose={() => setPaletteOpen(false)} />
      </Suspense>}
      <InstallJobsBar jobs={jobs} />
      <UpdatePrompt update={update} />
      {launch && (
        <Modal
          title={t('Запуск сборки')}
          onClose={() => {
            if (launch.running) return
            setLaunch(null)
          }}
        >
          <div className="launch">
            <div className="launch-summary">
              <div className="launch-profile">{launch.profile}</div>
              <div className="launch-msg">{launch.msg || t('Подготовка…')}</div>
            </div>
            <ProgressBar percent={launch.pct} large />
            <div className="launch-stage">
              {launch.running && <Spinner />}
              <span className="launch-stage-name">{launch.stage}</span>
              <span className="launch-pct mono">{Math.round(launch.pct)}%</span>
            </div>
            {launch.error && <div className="error-box">{launch.error}</div>}
            <div className="form-actions">
              {launch.running && (
                <>
                  <button className="btn" onClick={() => void cancelLaunch().catch(() => {})}>{t('Отменить запуск')}</button>
                  <button className="btn btn-danger" onClick={() => stop(launch.profile).catch(() => {})}>{t('Остановить игру')}</button>
                </>
              )}
              {!launch.running && <button className="btn btn-primary" onClick={() => setLaunch(null)}>{t('Закрыть')}</button>}
            </div>
          </div>
        </Modal>
      )}
      {crashes.length > 0 && !welcomeOpen && !launch && <Suspense fallback={<Spinner />}>
        <CrashDialog ctx={ctx} probe={probe} report={crashes[0]} close={() => setCrashes(prev => prev.slice(1))} />
      </Suspense>}
      {welcomeOpen && <Suspense fallback={<Spinner />}><WelcomeModal onDone={finishWelcome} /></Suspense>}
      {companion && !welcomeOpen && <Suspense fallback={null}><Companion
        downloading={Object.keys(jobs).some(key => /^(mr|cf)-mod:/.test(key))}
        error={!!launch?.error || !!crashes.length}
        launched={!!launch && !launch.running && !launch.error && launch.pct === 100}
      /></Suspense>}
      <ToastHost />
    </div>
  )
}
