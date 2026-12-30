import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react'
import { t, useLocale } from '../i18n'
import { useHome } from './HomeWidgets'
import { Boost } from './Boost'
import { useBuildCheck } from './BuildCheck'
import type { AppCtx } from '../App'
import {
  deleteProfile,
  duplicateProfile,
  errorText,
  listLogs,
  loadProfileSettings,
  openProfileFolder,
  pickJavaPath,
  readLog,
  renameProfile,
  saveProfileSettings,
  setProfileJavaMajor,
  setProfileLoader,
  setProfileRam,
  loaderId,
  type Profile,
  type ProfileSettings,
} from '../api'
import { AccountAvatar, Empty, ErrorBox, Field, Modal, PageHead, Spinner, toast } from '../ui'
import {
  BuildFace,
  BuildIconView,
  BUILD_FACES,
  buildIconOf,
  loadBuildIcons,
  saveBuildIcons,
  readBuildIconFile,
  type BuildIcon,
  type BuildIconOverrides,
} from '../BuildFace'
import { MaterialMoon, NightScene, OrbitScene, StarScene } from '../StarScene'
import {
  IconChevronLeft,
  IconChevronRight,
  IconContent,
  IconCopy,
  IconFile,
  IconFolder,
  IconPencil,
  IconPlay,
  IconPlus,
  IconX,
  IconSettings,
  IconStop,
  IconTrash,
} from '../icons'

import { JavaChoices, NumberField } from './ProfileControls'
import { LOADERS, LoaderChoices } from './LoaderChoices'

const BuildDialog = lazy(() => import('./BuildDialog'))

function loaderName(id: string): string {
  const found = LOADERS.find((l) => l.id === id)
  if (!found) return id
  return id === 'vanilla' ? 'Vanilla' : t(found.label)
}

// Render only the selected illustration, including live changes in the welcome dialog.
const Scene = memo(function Scene({ profile }: { profile?: string }) {
  const root = document.documentElement
  const [style, setStyle] = useState(root.dataset.uiStyle)
  useEffect(() => {
    const observer = new MutationObserver(() => setStyle(root.dataset.uiStyle))
    observer.observe(root, { attributes: true, attributeFilter: ['data-ui-style'] })
    return () => observer.disconnect()
  }, [root])
  if (style === 'material') return <MaterialMoon key={profile} />
  if (style === 'game') return <NightScene />
  if (style === 'motion') return <OrbitScene profile={profile} />
  return profile ? <div className="hero-art-stage" aria-hidden="true"><StarScene /></div>
    : <StarScene className="star-scene-sm" />
})

const pad2 = (n: number) => String(n).padStart(2, '0')

// Progress events update the hero, not every icon and title on the shelf.
const BuildCards = memo(function BuildCards({
  profiles, running, active, setActiveProfile, icons, launchingProfile,
}: Pick<AppCtx, 'profiles' | 'running' | 'setActiveProfile'> & {
  active: string
  icons: BuildIconOverrides
  launchingProfile?: string
}) {
  useLocale()
  const busyProfiles = new Set(running)
  return <>
    {profiles.map((p, i) => {
      const isRunning = busyProfiles.has(p.name)
      const launching = launchingProfile === p.name
      const isSelected = active === p.name
      const icon = buildIconOf(p, icons)
      const autoFace = icon.kind === 'face' && !icons.faces[p.name] && !p.icon?.startsWith('face:')
      return (
        <button
          key={p.name}
          className={`build-card${isSelected ? ' selected' : ''}`}
          onClick={() => setActiveProfile(p.name)}
          aria-pressed={isSelected}
        >
          <span className="build-card-top">
            <span className="build-card-num mono">{pad2(i + 1)}</span>
            <span className="build-card-glyph" aria-hidden="true">
              {autoFace && <span className="build-initial">{Array.from(p.name)[0]}</span>}
              <BuildIconView icon={icon} size={32} />
            </span>
          </span>
          <span className="build-card-name">{p.name}</span>
          <span className="build-card-meta mono">
            {p.version} · {loaderName(loaderId(p))}
            {p.loader_version ? ` ${p.loader_version}` : ''}
          </span>
          <span className="build-card-foot">
            {launching ? (
              <><Spinner /> {t('запуск…')}</>
            ) : isRunning ? (
              <><span className="run-dot" /> {t('запущена')}</>
            ) : (
              <><span className="build-card-open">{t('Открыть')}</span><IconChevronRight size={14} /></>
            )}
          </span>
        </button>
      )
    })}
  </>
})

export function BuildsScreen({ ctx }: { ctx: AppCtx }) {
  const home = useHome()
  const [boosting, setBoosting] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [settingsFor, setSettingsFor] = useState<Profile | null>(null)
  const [logsFor, setLogsFor] = useState<Profile | null>(null)
  const [transfer, setTransfer] = useState(false)
  const [renameFor, setRenameFor] = useState<Profile | null>(null)
  const [icons, setIcons] = useState<BuildIconOverrides>(loadBuildIcons)

  const rememberIcon = (name: string, icon: BuildIcon) => {
    setIcons((prev) => {
      const next: BuildIconOverrides = { faces: { ...prev.faces }, custom: { ...prev.custom } }
      if (icon.kind === 'custom') {
        next.custom[name] = icon.src
        delete next.faces[name]
      } else if (icon.kind === 'face') {
        next.faces[name] = icon.face
        delete next.custom[name]
      } else {
        delete next.faces[name]
        delete next.custom[name]
      }
      saveBuildIcons(next)
      return next
    })
  }

  const acc = ctx.accounts.find((a) => a.id === ctx.activeAccount) || null
  const selected = ctx.profiles.find((p) => p.name === ctx.activeProfile) || ctx.profiles[0] || null
  const selectedRunning = selected ? ctx.running.includes(selected.name) : false
  const selectedLaunching = selected ? ctx.launch?.profile === selected.name && ctx.launch.running : false

  const installing = Object.values(ctx.jobs).some(job => !job.done)
  const check = useBuildCheck(selected, selectedRunning || selectedLaunching, !!acc, installing || boosting)
  const boost = selected && <Boost profile={selected} busy={boosting} onBusy={setBoosting}
    disabled={selectedRunning || selectedLaunching || !!check.repairing || installing}/>

  const progress = selectedLaunching ? Math.round(Math.max(0, Math.min(100, ctx.launch?.pct ?? 0))) : 0

  const onPlay = () => {
    if (!selected) return
    if (selectedLaunching) {
      toast(t('Эта сборка уже запускается'))
    } else if (selectedRunning) {
      void ctx.stop(selected.name)
    } else {
      void ctx.play(selected)
    }
  }

  const selectedIndex = selected ? ctx.profiles.findIndex((p) => p.name === selected.name) : -1
  const switchBuild = (step: number) => {
    const count = ctx.profiles.length
    if (count > 1) ctx.setActiveProfile(ctx.profiles[(selectedIndex + step + count) % count].name)
  }

  return (
    <div className="screen builds-screen">
      <PageHead title={t('Сборки')} subtitle={t('Версии Minecraft, загрузчики и установленный контент')}>
        {ctx.profiles.length > 0 && home.button}
        <button className="btn" onClick={() => setTransfer(true)}><IconFolder size={16} />{t('Перенос сборок')}</button>
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          <IconPlus size={16} />
          {t('Новая сборка')}
        </button>
      </PageHead>

      {!selected ? (
        <section className="first-run">
          <div className="first-run-copy">
            <div className="first-run-kicker mono">{t('Чистый старт')}</div>
            <h2>{t('Собери свой первый мир')}</h2>
            <p>{t('Создай ванильную 1.21.4 или сборку с Fabric — лаунчер сам скачает версию и нужную Java.')}</p>
            <button className="btn btn-primary btn-lg" onClick={() => setCreateOpen(true)}>
              <IconPlus size={18} />
              {t('Создать сборку')}
            </button>
          </div>
          <div className="first-run-art" aria-hidden="true">
            <Scene />
          </div>
        </section>
      ) : (
        home.render(ctx, selected.name,
            <article className="hero-build">
              <div className="hero-copy">
                <div className="hero-kicker mono">
                  <span className="hero-kicker-mark" aria-hidden="true" />
                  {t('Активная сборка')}
                  <span className="build-switcher">
                    {ctx.profiles.length > 1 && (
                      <button type="button" aria-label={t('Предыдущая сборка')} title={t('Предыдущая сборка')} onClick={() => switchBuild(-1)}>
                        <IconChevronLeft size={16} />
                      </button>
                    )}
                    <span className="hero-kicker-index">{pad2(selectedIndex + 1)} / {pad2(ctx.profiles.length)}</span>
                    {ctx.profiles.length > 1 && (
                      <button type="button" aria-label={t('Следующая сборка')} title={t('Следующая сборка')} onClick={() => switchBuild(1)}>
                        <IconChevronRight size={16} />
                      </button>
                    )}
                  </span>
                </div>
                <div className="hero-title-row">
                  <span className="hero-face" aria-hidden="true">
                    <BuildIconView icon={buildIconOf(selected, icons)} size={38} />
                  </span>
                  <h2 className="hero-title" aria-live="polite" aria-atomic="true">
                    <span key={selected.name}>{selected.name}</span>
                  </h2>
                  {selectedRunning && <span className="badge badge-ok">{t('запущена')}</span>}
                </div>
                <p className="hero-meta">
                  <span className="mono">Minecraft {selected.version}</span>
                  <span className="hero-meta-sep" aria-hidden="true">/</span>
                  <span>
                    {loaderName(loaderId(selected))}
                    {selected.loader_version ? ` ${selected.loader_version}` : ''}
                  </span>
                </p>
                <div className="hero-actions">
                  <button
                    className={'btn btn-lg hero-play play-cta' + (selectedLaunching ? ' is-launching' : selectedRunning ? ' is-stop' : '')}
                    type="button"
                    disabled={check.repairing || boosting}
                    onClick={onPlay}
                    aria-busy={selectedLaunching}
                    title={selectedLaunching ? t('Подготовка игры') : selectedRunning ? t('Остановить игру') : t('Запустить сборку')}
                  >
                    <span className="play-cta-emblem" aria-hidden="true">
                      {selectedLaunching ? <Spinner /> : selectedRunning ? <IconStop size={24} /> : <IconPlay size={28} />}
                    </span>
                    <span className="play-cta-title">
                      {selectedLaunching ? t('Запуск…') : selectedRunning ? t('Остановить') : t('Играть')}
                    </span>
                    {selectedLaunching && (
                      <>
                        <span className="play-cta-percent mono">{progress}%</span>
                        <span className="play-cta-progress" aria-hidden="true" style={{ transform: `scaleX(${progress / 100})` }} />
                      </>
                    )}
                  </button>
                  <button className="btn btn-lg hero-settings" onClick={() => setSettingsFor(selected)}>
                    <IconSettings size={16} />
                    {t('Настройки')}
                  </button>
                  <button className="btn btn-lg hero-settings" onClick={() => ctx.openContent()}>
                    <IconContent size={16} />
                    {t('Каталог')}
                  </button>
                </div>
                <dl className="hero-facts">
                  <div className="hero-fact">
                    <dt className="mono">{t('Аккаунт')}</dt>
                    <dd>
                      {acc ? (
                        <>
                          <AccountAvatar account={acc} size={22} />
                          <span>{acc.nick}</span>
                          <button className="link-btn" onClick={() => ctx.goto('accounts')}>{t('сменить')}</button>
                        </>
                      ) : (
                        <>
                          <span className="hero-fact-empty">{t('не выбран')}</span>
                          <button className="link-btn" onClick={() => ctx.goto('accounts')}>{t('выбрать')}</button>
                        </>
                      )}
                    </dd>
                  </div>
                  <div className="hero-fact">
                    <dt className="mono">{t('Статус')}</dt>
                    <dd>
                      <span className={`status-dot${selectedRunning || check.ready ? ' on' : check.problem ? ' check-warning' : ''}`} aria-hidden="true" />
                      {selectedLaunching
                        ? t('запуск…')
                        : selectedRunning
                          ? t('игра запущена')
                          : check.status}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="hero-art">
                <Scene profile={selected.name} />
                <span className="hero-watermark mono" aria-hidden="true">{loaderId(selected)}</span>
                <span className="hero-tag mono">
                  {loaderId(selected)}
                  {selected.loader_version ? ` ${selected.loader_version}` : ''} · {selected.version}
                </span>
              </div>

              <div className="hero-tools">
                {check.button}
                {boost}
                <button
                  className="tool-btn"
                  onClick={() => void openProfileFolder(selected.name).catch((err) => toast(errorText(err), 'error'))}
                >
                  <IconFolder size={16} />
                  {t('Открыть папку')}
                </button>
                <button className="tool-btn" onClick={() => setLogsFor(selected)}>
                  <IconFile size={16} />
                  {t('Логи')}
                </button>
                <button
                  className="tool-btn"
                  onClick={() => void duplicateProfile(selected.name)
                    .then(() => ctx.reloadProfiles())
                    .then(() => toast(t('Сборка скопирована'), 'success'))
                    .catch((err) => toast(errorText(err), 'error'))}
                >
                  <IconCopy size={16} />
                  {t('Дублировать')}
                </button>
                <button className="tool-btn" onClick={() => setRenameFor(selected)}>
                  <IconPencil size={16} />
                  {t('Переименовать')}
                </button>
                <button
                  className="tool-btn tool-btn-danger hero-tool-end"
                  onClick={() => {
                    if (!window.confirm(t('Удалить сборку «{name}» вместе со всеми модами и мирами?', { name: selected.name }))) return
                    void deleteProfile(selected.name)
                      .then(() => ctx.reloadProfiles())
                      .then(() => {
                        if (ctx.activeProfile === selected.name) ctx.setActiveProfile('')
                        toast(t('Сборка удалена'))
                      })
                      .catch((err) => toast(errorText(err), 'error'))
                  }}
                >
                  <IconTrash size={16} />
                  {t('Удалить сборку')}
                </button>
              </div>
            </article>,
          <section className="shelf" aria-label={t('Все сборки')}>
            <div className="shelf-head">
              <h2>{t('Все сборки')}</h2>
              <span className="shelf-count mono">{pad2(ctx.profiles.length)}</span>
            </div>
            <div className="shelf-grid">
              <BuildCards profiles={ctx.profiles} running={ctx.running} active={selected.name}
                setActiveProfile={ctx.setActiveProfile} icons={icons}
                launchingProfile={ctx.launch?.running ? ctx.launch.profile : undefined} />
              <button className="build-card build-card-new" onClick={() => setCreateOpen(true)}>
                <span className="build-card-new-icon"><IconPlus size={20} /></span>
                <span className="build-card-name">{t('Новая сборка')}</span>
                <span className="build-card-meta">Vanilla, Fabric, NeoForge…</span>
              </button>
            </div>
          </section>,
          <>
            <button className="btn btn-icon" disabled={ctx.profiles.length < 2} title={t('Предыдущая сборка')} onClick={() => switchBuild(-1)}><IconChevronLeft/></button>
            <strong>{selected.name}</strong>
            <button className="btn btn-icon" disabled={ctx.profiles.length < 2} title={t('Следующая сборка')} onClick={() => switchBuild(1)}><IconChevronRight/></button>
            <button className="btn btn-primary" disabled={check.repairing || boosting || selectedLaunching} onClick={onPlay}>{selectedRunning ? t('Остановить') : t('Играть')}</button>
            {check.button}{boost}
            <button className="btn" onClick={() => setSettingsFor(selected)}>{t('Настройки')}</button>
          </>
        )
      )}
      {home.dialog}

      {(createOpen || transfer) && (
        <Suspense fallback={<Spinner />}>
          <BuildDialog ctx={ctx} transfer={transfer} selected={selected?.name} onClose={() => { setCreateOpen(false); setTransfer(false) }} />
        </Suspense>
      )}
      {settingsFor && (
        <ProfileSettingsModal
          ctx={ctx}
          profile={settingsFor}
          initialIcon={buildIconOf(settingsFor, icons)}
          initialCustom={icons.custom[settingsFor.name] || null}
          onIconChange={rememberIcon}
          onClose={() => setSettingsFor(null)}
        />
      )}
      {check.dialog}
      {logsFor && <LogsModal profile={logsFor} onClose={() => setLogsFor(null)} />}
      {renameFor && <RenameModal ctx={ctx} profile={renameFor} onClose={() => setRenameFor(null)} />}
    </div>
  )
}

function ProfileSettingsModal({
  ctx,
  profile,
  initialIcon,
  initialCustom,
  onIconChange,
  onClose,
}: {
  ctx: AppCtx
  profile: Profile
  initialIcon: BuildIcon
  initialCustom: string | null
  onIconChange: (name: string, icon: BuildIcon) => void
  onClose: () => void
}) {
  const [settings, setSettings] = useState<ProfileSettings | null>(null)
  const [icon, setIcon] = useState<BuildIcon>(initialIcon)
  const [custom, setCustom] = useState<string | null>(initialCustom)
  const [iconBusy, setIconBusy] = useState(false)
  const packIcon = profile.icon && /^https?:\/\//i.test(profile.icon) ? profile.icon : null
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [ramMb, setRamMb] = useState<number | ''>(0)
  const [jvmArgs, setJvmArgs] = useState('')
  const [width, setWidth] = useState<number | ''>(0)
  const [height, setHeight] = useState<number | ''>(0)
  const [javaPath, setJavaPath] = useState('')
  const [javaMajor, setJavaMajor] = useState<number | null>(null)
  const [version, setVersion] = useState(profile.version)
  const [loader, setLoader] = useState(loaderId(profile))
  const [loaderVersion, setLoaderVersion] = useState(profile.loader_version || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    loadProfileSettings(profile.name)
      .then((s) => {
        setSettings(s)
        setRamMb(Number(s.ramMb) || 0)
        setJvmArgs(s.jvmArgs || '')
        setWidth(Number(s.width) || 0)
        setHeight(Number(s.height) || 0)
        setJavaPath(s.javaPath || '')
        setJavaMajor(s.javaMajor ?? null)
      })
      .catch((e) => setErr(errorText(e)))
  }, [profile.name])

  const pickCustomIcon = (file: File | null) => {
    if (!file) return
    setIconBusy(true)
    readBuildIconFile(file)
      .then((src) => {
        setCustom(src)
        setIcon({ kind: 'custom', src })
      })
      .catch((e) => toast(e instanceof Error ? e.message : errorText(e), 'error'))
      .finally(() => setIconBusy(false))
  }

  const save = async () => {
    setErr('')
    setBusy(true)
    try {
      await saveProfileSettings(profile.name, jvmArgs, Math.max(0, Math.floor(Number(width))), Math.max(0, Math.floor(Number(height))), javaPath.trim())
      await setProfileRam(profile.name, Math.max(0, Math.floor(Number(ramMb))))
      if (!javaPath.trim()) await setProfileJavaMajor(profile.name, javaMajor)
      const nextLoader = loaderId({ ...profile, loader, fabric: loader === 'fabric' })
      if (version !== profile.version || nextLoader !== loaderId(profile) || (loaderVersion || null) !== (profile.loader_version || null)) {
        if (!window.confirm(t('Смена версии или загрузчика перестраивает сборку. Продолжить?'))) {
          setBusy(false)
          return
        }
        await setProfileLoader(profile.name, version, nextLoader, loaderVersion || null)
      }
      onIconChange(profile.name, icon)
      await ctx.reloadProfiles()
      toast(t('Настройки сохранены'), 'success')
      onClose()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={t('Настройки: {name}', { name: profile.name })}
      onClose={onClose}
      wide
      footer={settings && (
        <>
          <ErrorBox text={err} />
          <div className="form-actions">
            <button className="btn" onClick={onClose}>{t('Отмена')}</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? t('Сохранение…') : t('Сохранить')}</button>
          </div>
        </>
      )}
    >
      {!settings && err ? <ErrorBox text={err} /> : !settings ? (
        <div className="row gap"><Spinner /> {t('Загрузка…')}</div>
      ) : (
        <div className="form">
          <div className="field">
            <span className="field-label">{t('Иконка сборки')}</span>
            <div className="face-picker" role="group" aria-label={t('Иконка сборки')}>
              {packIcon && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={icon.kind === 'pack'}
                  className={`face-option face-option-custom${icon.kind === 'pack' ? ' on' : ''}`}
                  onClick={() => setIcon({ kind: 'pack', src: packIcon })}
                >
                  <img className="face-custom-thumb" src={packIcon} width={30} height={30} alt="" draggable={false} />
                  <span>{t('Логотип сборки')}</span>
                </button>
              )}
              {BUILD_FACES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={icon.kind === 'face' && icon.face === f.id}
                  className={`face-option${icon.kind === 'face' && icon.face === f.id ? ' on' : ''}`}
                  onClick={() => setIcon({ kind: 'face', face: f.id })}
                >
                  <BuildFace face={f.id} size={30} />
                  <span>{t(f.label)}</span>
                </button>
              ))}
              {custom && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={icon.kind === 'custom'}
                  className={`face-option face-option-custom${icon.kind === 'custom' ? ' on' : ''}`}
                  onClick={() => setIcon({ kind: 'custom', src: custom })}
                >
                  <img className="face-custom-thumb" src={custom} width={30} height={30} alt="" draggable={false} />
                  <span>{t('Свой')}</span>
                </button>
              )}
              <button
                type="button"
                className="face-option face-option-upload"
                disabled={iconBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                <IconPlus size={16} />
                <span>{iconBusy ? t('Загрузка…') : t('Свой значок…')}</span>
              </button>
              <input
                ref={fileInputRef}
                className="face-file-input"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files && e.target.files[0]
                  e.target.value = ''
                  pickCustomIcon(file || null)
                }}
              />
            </div>
            <span className="field-hint">{t('Логотип сборки из каталога, одно из четырёх стандартных лиц или свой файл: PNG, JPG, WEBP, SVG — картинка обрежется в квадрат')}</span>
          </div>
          <div className="grid2 profile-options">
            <NumberField label={t('Память (МБ)')} hint={t('0 — выбрать автоматически')} step={256} value={ramMb} change={setRamMb} />
            <JavaChoices major={javaMajor} manual={!!javaPath.trim()} change={setJavaMajor} />
            <NumberField label={t('Ширина окна')} hint={t('0 — по умолчанию')} value={width} change={setWidth} />
            <NumberField label={t('Высота окна')} hint={t('0 — по умолчанию')} value={height} change={setHeight} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="profile-java-path">{t('Путь к Java')}</label>
            <div className="row gap java-path">
              <input id="profile-java-path" className="input" value={javaPath} onChange={(e) => setJavaPath(e.target.value)} placeholder={t('Авто')} />
              {javaPath && (
                <button type="button" className="btn btn-icon" aria-label={t('Сбросить') + ' · ' + t('Путь к Java')}
                  title={t('Сбросить')} onClick={() => setJavaPath('')}><IconX /></button>
              )}
              <button type="button" className="btn" onClick={() => void pickJavaPath().then((j) => { if (j) setJavaPath(j.path) }).catch((e) => toast(errorText(e), 'error'))}>{t('Выбрать…')}</button>
            </div>
            <span className="field-hint">{t('Оставь пустым, чтобы лаунчер сам подобрал или скачал нужную Java')}</span>
          </div>
          <Field label={t('Аргументы JVM')} hint={t('Например: -XX:+UseG1GC. Размер памяти задаётся отдельно.')}>
            <input className="input" value={jvmArgs} onChange={(e) => setJvmArgs(e.target.value)} placeholder="-XX:+UseG1GC" />
          </Field>
          <details className="details">
            <summary>{t('Версия и загрузчик')}</summary>
            <div className="grid2" style={{ marginTop: 10 }}>
              <Field label={t('Версия Minecraft')}>
                <input className="input" value={version} onChange={(e) => setVersion(e.target.value)} />
              </Field>
              <LoaderChoices value={loader} change={id => { setLoader(id); setLoaderVersion('') }} />
              <Field label={t('Версия загрузчика')} hint={t('Пусто — рекомендуемая')}>
                <input className="input" value={loaderVersion} onChange={(e) => setLoaderVersion(e.target.value)} />
              </Field>
            </div>
          </details>
        </div>
      )}
    </Modal>
  )
}

function LogsModal({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [files, setFiles] = useState<string[] | null>(null)
  const [current, setCurrent] = useState<string>('')
  const [text, setText] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    listLogs(profile.name)
      .then((list) => {
        setFiles(list)
        if (list[0]) setCurrent(list[0])
      })
      .catch((e) => setErr(errorText(e)))
  }, [profile.name])

  useEffect(() => {
    if (!current) return
    setErr('')
    readLog(profile.name, current)
      .then(setText)
      .catch((e) => setErr(errorText(e)))
  }, [profile.name, current])

  return (
    <Modal title={t('Логи: {name}', { name: profile.name })} onClose={onClose} wide>
      {err && <ErrorBox text={err} />}
      {files === null ? (
        <div className="row gap"><Spinner /> {t('Загрузка…')}</div>
      ) : files.length === 0 ? (
        <Empty text={t('Логов пока нет')} />
      ) : (
        <>
          <div className="row gap" style={{ marginBottom: 10 }}>
            <select className="input" value={current} onChange={(e) => setCurrent(e.target.value)}>
              {files.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <pre className="log-view">{text || t('Пусто')}</pre>
        </>
      )}
    </Modal>
  )
}

function RenameModal({ ctx, profile, onClose }: { ctx: AppCtx; profile: Profile; onClose: () => void }) {
  const [name, setName] = useState(profile.name)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!name.trim()) {
      setErr(t('Имя не может быть пустым'))
      return
    }
    setBusy(true)
    try {
      await renameProfile(profile.name, name.trim())
      if (ctx.activeProfile === profile.name) ctx.setActiveProfile(name.trim())
      await ctx.reloadProfiles()
      toast(t('Сборка переименована'), 'success')
      onClose()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={t('Переименовать сборку')} onClose={onClose}>
      <div className="form">
        <Field label={t('Новое имя')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <ErrorBox text={err} />
        <div className="form-actions">
          <button className="btn" onClick={onClose}>{t('Отмена')}</button>
          <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{t('Переименовать')}</button>
        </div>
      </div>
    </Modal>
  )
}
