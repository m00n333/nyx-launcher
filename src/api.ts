import { Channel, invoke as tauriInvoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getLocale, t } from './i18n'

export const hasTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!hasTauri()) return Promise.reject(new Error(t('Приложение запущено вне Tauri')))
  return tauriInvoke<T>(cmd, args)
}

export function onEvent<T>(name: string, handler: (payload: T) => void): Promise<UnlistenFn | null> {
  if (!hasTauri()) return Promise.resolve(null)
  return listen<T>(name, (e) => handler(e.payload))
}

export function errorText(e: unknown): string {
  if (typeof e === 'string') return e
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}

// ---------------------------------------------------------------- profiles

export interface Profile {
  name: string
  version: string
  fabric: boolean
  loader?: string | null
  loader_version?: string | null
  icon?: string | null
}

export interface McVersion {
  id: string
  kind: string
}

export interface LoaderBuild {
  version: string
  stable: boolean
  recommended: boolean
}

export interface ProfileSettings {
  jvmArgs?: string
  width?: number
  height?: number
  javaPath?: string
  javaMajor?: number | null
  ramMb?: number
  modpackSlug?: string
  modpackVersionId?: string
}

export const listProfiles = () => invoke<Profile[]>('list_profiles')
export const createProfile = (
  name: string,
  version: string,
  fabric: boolean,
  loader: string,
  icon: string | null,
  loaderVersion: string | null = null,
) => invoke<Profile>('create_profile', { name, version, fabric, loader, loaderVersion, icon })
export const deleteProfile = (name: string) => invoke<Profile[]>('delete_profile', { name })
export const renameProfile = (name: string, newName: string) =>
  invoke<Profile[]>('rename_profile', { name, newName })
export const duplicateProfile = (name: string) => invoke<Profile[]>('duplicate_profile', { name })
export const setProfileLoader = (
  name: string,
  version: string,
  loader: string,
  loaderVersion: string | null = null,
) => invoke<Profile[]>('set_profile_loader', { name, version, loader, loaderVersion })
export const openProfileFolder = (name: string) => invoke<void>('open_profile_folder', { name })
export const listVersionsTyped = () => invoke<McVersion[]>('list_versions_typed')
export const listLoaderVersions = (loader: string, mcVersion: string) =>
  invoke<LoaderBuild[]>('list_loader_versions', { loader, mcVersion })
export const loadProfileSettings = (profile: string) =>
  invoke<ProfileSettings>('load_profile_settings', { profile })
export const saveProfileSettings = (
  profile: string,
  jvmArgs: string,
  width: number,
  height: number,
  javaPath: string,
) => invoke<void>('save_profile_settings', { profile, jvmArgs, width, height, javaPath })
export const setProfileRam = (profile: string, mb: number) =>
  invoke<void>('set_profile_ram', { profile, mb })
export const setProfileJavaMajor = (profile: string, major: number | null) =>
  invoke<string>('set_profile_java_major', { profile, major })
export const getPlaytime = (profile: string) => invoke<number>('get_playtime', { profile })
export const listLogs = (profile: string) => invoke<string[]>('list_logs', { profile })
export const readLog = (profile: string, name: string) => invoke<string>('read_log', { profile, name })

// ---------------------------------------------------------------- launch

export interface LaunchAuth {
  kind: 'offline' | 'microsoft' | 'ely'
  accountId?: string
  uuid?: string
  xuid?: string
}

export interface LaunchProgress {
  stage: string
  pct: number
  msg: string
}

export const launchProfile = (
  profile: string,
  nick: string,
  ramMb: number,
  auth: LaunchAuth,
  prepMs?: number,
) => invoke<string>('launch_profile', { profile, nick, ramMb, auth, prepMs })
export const frontendReadyCall = () => invoke<unknown>('frontend_ready').catch(() => null)
export const launchProgressEvent = (handler: (p: LaunchProgress) => void) =>
  onEvent<LaunchProgress>('launch-progress', handler)
export const gameExitEvent = (handler: (profile: string) => void) => onEvent<string>('game-exit', handler)
export const cancelLaunch = () => invoke<void>('cancel_launch')
export const stopGame = (profile?: string | null) => invoke<void>('stop_game', { profile: profile || null })
export const runningGames = () => invoke<string[]>('running_games')
export const quickPlay = (
  profile: string,
  nick: string,
  ramMb: number,
  world: string | null,
  server: string | null,
  auth?: LaunchAuth,
  prepMs?: number,
) => invoke<string>('quick_play', { profile, nick, ramMb, world, server, auth, prepMs })

// ---------------------------------------------------------------- accounts

export interface Account {
  id: string
  nick: string
  kind: 'offline' | 'microsoft' | 'ely'
  uuid?: string
  xuid?: string
}

export interface DeviceStart {
  device_code: string
  user_code: string
  verification_uri?: string
  mode?: 'browser' | 'device'
  interval?: number
  expires_in?: number
}

export interface DevicePoll {
  status: string
  nick: string
  uuid?: string
  xuid?: string
  expires_in?: number
}

export interface MsSessionResult {
  status: 'ok' | 'relogin' | 'unavailable' | 'none' | 'expired'
  nick?: string
  uuid?: string
  xuid?: string
  expires_in?: number
}

export const accountsLoad = () =>
  invoke<{ accounts: Account[]; active: string } | null>('accounts_load')
export const accountsSync = (accounts: Account[], active: string) =>
  invoke<void>('accounts_sync', { accounts, active })
export const sessionStatus = (accountIds: string[]) =>
  invoke<{ accounts: Record<string, boolean> }>('session_status', { accountIds })
export const msDeviceStart = () => invoke<DeviceStart>('ms_device_start')
export const msDevicePoll = (deviceCode: string) => invoke<DevicePoll>('ms_device_poll', { deviceCode })
export const msSessionCommit = (deviceCode: string, accountId: string) =>
  invoke<void>('ms_session_commit', { deviceCode, accountId })
export const msSessionRefresh = (accountId: string) => invoke<MsSessionResult>('ms_session_refresh', { accountId })
export const msSessionValidate = (accountId: string) => invoke<MsSessionResult>('ms_session_validate', { accountId })
export const msSessionForget = (accountId: string) => invoke<void>('ms_session_forget', { accountId })
export const openUrl = (url: string) => invoke<void>('open_url', { url })

// ---------------------------------------------------------------- content

export interface ModFile {
  name: string
  enabled: boolean
  project_id?: string
  version_number?: string
  title?: string
  icon_url?: string
  author?: string
  description?: string
  mc?: string
  loader?: string
  loaders?: string[]
  size: number
  scanned: boolean
  locked?: boolean
  tags?: string[]
  origin?: string
  pending?: string
}

export interface UpdateInfo {
  file_name: string
  new_version_id: string
  new_version_number: string
  old_version_number?: string
  title?: string
  changelog?: string
}

export interface VersionChoice {
  id: string
  version_number?: string
  name?: string
  date?: string
  type?: string
}

export interface ContentInstall {
  file: string
  mismatch: string
  warning: string
}

/** kind: Modrinth kind — mods uses "mod", others "resourcepack" | "shader" | "datapack". */
export type ContentKind = 'mod' | 'resourcepack' | 'shader' | 'datapack'

export const contentFolder = (kind: ContentKind): string =>
  kind === 'mod' ? 'mods' : kind === 'resourcepack' ? 'resourcepacks' : kind === 'shader' ? 'shaderpacks' : 'datapacks'
export const kindLabel: Record<ContentKind, string> = {
  mod: 'Моды',
  resourcepack: 'Ресурспаки',
  shader: 'Шейдеры',
  datapack: 'Датапаки',
}

export interface ContentScan {
  scanned: number
  identified: number
  modrinth: number
  curseforge: number
  items: ModFile[]
}

export interface BuildCheck {
  blocking: boolean
  checked: number
  issues: { kind: 'missing' | 'disabled' | 'game' | 'version' | 'loader' | 'conflict', title: string, need: string, file: string }[]
  installed: string[]
  locked: boolean
}
export const checkBuild = (profile: string, repair = false) =>
  invoke<BuildCheck>('check_build', { profile, repair })

export const scanContent = (profile: string, kind: ContentKind) =>
  invoke<ContentScan>('scan_content', { profile, kind })
export const enabledModCount = (profile: string) => invoke<number>('enabled_mod_count', { profile })
export const listContent = (profile: string, kind: ContentKind) =>
  invoke<ModFile[]>('list_content', { profile, kind })
export const toggleContent = (profile: string, kind: ContentKind, name: string, enable: boolean) =>
  invoke<void>('toggle_content', { profile, kind, name, enable })
export const deleteContent = (profile: string, kind: ContentKind, name: string) =>
  invoke<void>('delete_content', { profile, kind, name })
export const checkUpdates = (profile: string, kind: ContentKind) =>
  invoke<UpdateInfo[]>('check_updates', { profile, kind })
export const updateContent = (profile: string, kind: ContentKind, name: string) =>
  invoke<string>('update_content', { profile, kind, name })
export const updateAll = (profile: string, kind: ContentKind) =>
  invoke<number>('update_all', { profile, kind })
export const contentVersions = (profile: string, kind: ContentKind, name: string) =>
  invoke<VersionChoice[]>('content_versions', { profile, kind, name })
export const setContentVersion = (profile: string, kind: ContentKind, name: string, versionId: string) =>
  invoke<void>('set_content_version', { profile, kind, name, versionId })
export const pickContentFiles = (kind: ContentKind) =>
  invoke<string[]>('pick_content_files', { kind })
export const addLocalFile = (profile: string, kind: ContentKind, path: string) =>
  invoke<string>('add_local_file', { profile, kind, path })

export const installContent = (
  project: string,
  gameVersion: string,
  profile: string,
  kind: ContentKind,
  allowMismatch = false,
) => invoke<ContentInstall>('install_content', { project, gameVersion, profile, kind, allowMismatch })
export const installVersion = (
  project: string,
  versionId: string,
  profile: string,
  kind: ContentKind,
  allowMismatch = false,
) => invoke<ContentInstall>('install_version', { project, versionId, profile, kind, allowMismatch })

export interface InstallJobProgress {
  key: string
  title: string
  pct: number
  msg: string
  done: boolean
  error: string
  pausable: boolean
  bps?: number
  eta?: number | null
}
export const activeInstalls = () => invoke<InstallJobProgress[]>('active_installs', {})
export const cancelInstall = (key: string) => invoke<boolean>('cancel_install', { key })
export const pauseInstall = (key: string, paused: boolean) => invoke<boolean>('pause_install', { key, paused })

// ---------------------------------------------------------------- modpacks

export interface ModpackVersion {
  id: string
  name?: string
  version_number?: string
  date?: string
  changelog?: string
  type?: string
}

export const installModpackVersion = (slug: string, versionId: string) =>
  invoke<Profile>('install_modpack_version', { slug, versionId })
export const modpackInfo = (profile: string) => invoke<{ slug: string; versionId: string }>('modpack_info', { profile })
export const modpackVersions = (slug: string) => invoke<ModpackVersion[]>('modpack_versions', { slug })
export const updateModpack = (profile: string, versionId: string) =>
  invoke<Profile>('update_modpack', { profile, versionId })

// ---------------------------------------------------------------- worlds

export interface WorldInfo {
  folder: string
  name: string
  last_played: number
  size_bytes: number
  icon: string
  mode: string
  hardcore: boolean
  cheats: boolean
  difficulty: string
  version: string
  seed: string
  backups: number
  unreadable: boolean
}

export interface ServerEntry {
  name: string
  ip: string
}

export const worldDetails = (profile: string) => invoke<WorldInfo[]>('world_details', { profile })
export const deleteWorld = (profile: string, folder: string) => invoke<void>('delete_world', { profile, folder })
export const renameWorld = (profile: string, folder: string, name: string) =>
  invoke<WorldInfo>('rename_world', { profile, folder, name })
export const duplicateWorld = (profile: string, folder: string) =>
  invoke<WorldInfo>('duplicate_world', { profile, folder })
export const exportWorld = (profile: string, folder: string) =>
  invoke<string | null>('export_world', { profile, folder })
export const importWorld = (profile: string) => invoke<WorldInfo>('import_world', { profile })
export const backupWorld = (profile: string, folder: string) => invoke<string>('backup_world', { profile, folder })
export const listBackups = (profile: string) => invoke<string[]>('list_backups', { profile })
export const restoreWorldBackup = (profile: string, file: string) =>
  invoke<WorldInfo>('restore_world_backup', { profile, file })
export const deleteWorldBackup = (profile: string, file: string) =>
  invoke<void>('delete_world_backup', { profile, file })
export const openWorldFolder = (profile: string, folder: string) =>
  invoke<void>('open_world_folder', { profile, folder })

export const listServers = (profile: string) => invoke<ServerEntry[]>('list_servers', { profile })
export const addServer = (profile: string, name: string, ip: string) =>
  invoke<ServerEntry[]>('add_server', { profile, name, ip })
export const removeServer = (profile: string, ip: string) =>
  invoke<ServerEntry[]>('remove_server', { profile, ip })
export interface PingResult {
  online: number
  max: number
  motd: string
  version: string
  favicon: string | null
  ms: number
}
export const pingServer = (addr: string) => invoke<PingResult>('ping_server', { addr })

// ---------------------------------------------------------------- skins

export interface TextureEntry {
  file: string
  name: string
  slim: boolean
  slimManual: boolean
  data: string
}
export type TextureKind = 'skins' | 'capes'
export const listTextures = (kind: TextureKind) => invoke<TextureEntry[]>('list_textures', { kind })
export const saveTexture = (kind: TextureKind, name: string, data: string, slim: boolean) =>
  invoke<TextureEntry[]>('save_texture', { kind, name, data, slim })
export const deleteTexture = (kind: TextureKind, file: string) =>
  invoke<TextureEntry[]>('delete_texture', { kind, file })
export const setTextureSlim = (kind: TextureKind, file: string, slim: boolean, manual: boolean) =>
  invoke<TextureEntry[]>('set_texture_slim', { kind, file, slim, manual })
export const setLocalSkin = (skin: string | null, cape: string | null, slim: boolean) =>
  invoke<void>('set_local_skin', { skin, cape, slim })

export interface MsCape {
  id: string
  alias: string
  url: string | null
  active: boolean
}
export interface MsProfile {
  uuid: string
  nick: string
  skin: string | null
  slim: boolean
  capes: MsCape[]
}
export const msProfile = (accountId: string) => invoke<MsProfile>('ms_profile', { accountId })
export const accountFace = (accountId: string, nick: string, kind: Account['kind']) =>
  invoke<string>('account_face', { accountId, nick, kind })
export const msUploadSkin = (accountId: string, pngBase64: string, slim: boolean) =>
  invoke<{ skin: string | null }>('ms_upload_skin', { accountId, pngBase64, slim })
export const msResetSkin = (accountId: string) => invoke<unknown>('ms_reset_skin', { accountId })
export const msSetCape = (accountId: string, capeId: string) =>
  invoke<unknown>('ms_set_cape', { accountId, capeId })

// ---------------------------------------------------------------- java / system

export interface JavaInfo {
  path: string
  version: string
}
export interface JavaRuntime {
  major: number
  size: number
  path: string
  in_use: boolean
}
export const detectJava = () => invoke<JavaInfo[]>('detect_java')
export const defaultJava = () => invoke<JavaInfo | null>('default_java')
export const setDefaultJava = (path: string | null) => invoke<void>('set_default_java', { path })
export const pickJavaPath = () => invoke<JavaInfo | null>('pick_java_path')
export const testJava = (path: string) => invoke<string>('test_java', { path })
export const javaMajors = () => invoke<number[]>('java_majors')
export const listJavaRuntimes = () => invoke<JavaRuntime[]>('list_java_runtimes')
export const downloadJavaRuntime = (major: number) => invoke<string>('download_java_runtime', { major })
export const removeJavaRuntime = (major: number) => invoke<number>('remove_java_runtime', { major })

export const gameDir = () => invoke<string>('game_dir')
export const pickGameDir = () => invoke<string | null>('pick_game_dir')
export const setGameDir = (path: string, moveData: boolean) =>
  invoke<string>('set_game_dir', { path, moveData })
export const openGameFolder = () => invoke<void>('open_game_folder')
export const cacheSize = () => invoke<number>('cache_size')
export const clearCache = () => invoke<number>('clear_cache')
export const appVersion = () => invoke<string>('app_version')
export const checkLauncherUpdate = () => invoke<string | null>('check_launcher_update')
export const downloadLauncherUpdate = () => invoke<void>('download_launcher_update')
export const installLauncherUpdate = () => invoke<void>('install_launcher_update')
export const autostartState = () => invoke<boolean>('autostart_state')
export const autostartSet = (on: boolean) => invoke<boolean>('autostart_set', { on })
export const setAppIcon = (id: string, pngBase64: string | null) =>
  invoke<void>('set_app_icon', { id, pngBase64 })

// ---------------------------------------------------------------- Modrinth API

const MR = 'https://api.modrinth.com/v2'

export interface MrHit {
  project_id: string
  slug: string
  title: string
  description: string
  author?: string
  icon_url: string | null
  downloads: number
  follows?: number
  categories?: string[]
  versions?: string[]
  project_type?: string
}
export interface MrSearchResult {
  hits: MrHit[]
  total_hits: number
}
export interface MrFile {
  filename: string
  primary: boolean
  url: string
  size?: number
}
export interface MrDependency {
  version_id?: string | null
  project_id?: string | null
  dependency_type: string
}
export interface MrVersion {
  id: string
  project_id: string
  name: string
  version_number: string
  version_type: string
  date_published: string
  downloads?: number
  changelog?: string | null
  game_versions: string[]
  loaders: string[]
  files: MrFile[]
  dependencies: MrDependency[]
}

async function mrGet<T>(path: string): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const r = await fetch(MR + path, { headers: { Accept: 'application/json' }, signal: controller.signal })
    if (!r.ok) throw new Error(`Modrinth: HTTP ${r.status}`)
    return (await r.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

export const MODRINTH_PAGE_SIZE = 20

export async function mrSearch(
  query: string,
  projectType: 'mod' | 'resourcepack' | 'shader' | 'datapack' | 'modpack',
  opts: { gameVersion?: string; loader?: string; sort?: string; offset?: number } = {},
): Promise<MrSearchResult> {
  const facets: string[][] = [projectType === 'datapack' ? ['categories:datapack'] : ['project_type:' + projectType]]
  if (opts.gameVersion) facets.push(['versions:' + opts.gameVersion])
  if (opts.loader && (projectType === 'mod' || projectType === 'modpack')) {
    if (projectType === 'modpack' || opts.loader !== 'vanilla') facets.push(['categories:' + opts.loader])
  }
  const params = new URLSearchParams({
    query,
    limit: String(MODRINTH_PAGE_SIZE),
    offset: String(opts.offset ?? 0),
    index: opts.sort ?? 'relevance',
    facets: JSON.stringify(facets),
  })
  return mrGet<MrSearchResult>('/search?' + params.toString())
}

export function mrVersions(
  projectId: string,
  opts: { gameVersion?: string; loader?: string } = {},
): Promise<MrVersion[]> {
  const params = new URLSearchParams()
  if (opts.gameVersion) params.set('game_versions', JSON.stringify([opts.gameVersion]))
  if (opts.loader) params.set('loaders', JSON.stringify([opts.loader]))
  const q = params.toString()
  return mrGet<MrVersion[]>(`/project/${encodeURIComponent(projectId)}/version${q ? '?' + q : ''}`)
}

export function mrProject(projectId: string): Promise<MrHit & { body?: string }> {
  return mrGet(`/project/${encodeURIComponent(projectId)}`)
}

export function loaderId(p: Profile): string {
  const l = (p.loader || (p.fabric ? 'fabric' : 'vanilla')).toLowerCase()
  return l
}

export const formatBytes = (n: number): string => {
  if (!Number.isFinite(n) || n <= 0) return `0 ${t('Б')}`
  if (n < 1024) return `${n} ${t('Б')}`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} ${t('КБ')}`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} ${t('МБ')}`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} ${t('ГБ')}`
}

export const formatDate = (unixSeconds: number): string => {
  if (!unixSeconds) return '—'
  try {
    const locale = getLocale()
    return new Date(unixSeconds * 1000).toLocaleString(locale === 'pt' ? 'pt-BR' : locale === 'zh' ? 'zh-CN' : locale)
  } catch {
    return '—'
  }
}

export function elyLogin(attempt: number, showCode: (code: string) => void) {
  const onCode = new Channel<string>(showCode)
  return invoke<Account>('ely_login', { attempt, onCode })
}
export const elyCancel = (attempt: number) => invoke<void>('ely_cancel', { attempt })
export const elyForget = (accountId: string) => invoke<boolean>('ely_forget', { accountId })
export const transferImport = (folder: boolean) => invoke<Profile>('transfer_import', { folder })
export const transferExport = (profile: string) => invoke<void>('transfer_export', { profile })
