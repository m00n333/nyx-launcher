import { useState } from 'react'
import { checkBuild, errorText, installVersion, listContent, loaderId, mrVersions, type ModFile, type MrVersion, type Profile } from '../api'
import { t } from '../i18n'
import { IconDownload } from '../icons'
import { Modal, Spinner } from '../ui'

const mods = [
  { id: 'AANobbMI', name: 'Sodium', loaders: ['fabric', 'quilt', 'neoforge'], renderer: true },
  { id: 'sk9rgfiA', name: 'Embeddium', loaders: ['forge'], renderer: true },
  { id: 'gvQqBUqZ', name: 'Lithium', loaders: ['fabric', 'quilt', 'neoforge'] },
  { id: 'uXXizFIs', name: 'FerriteCore', loaders: ['fabric', 'quilt', 'neoforge', 'forge'] },
  { id: 'nmDcB62a', name: 'ModernFix', loaders: ['forge'] },
]

export function boostPlan(loader: string, files: Pick<ModFile, 'name' | 'title' | 'project_id'>[]) {
  // Include disabled files too. Don't undo the player's choice by adding a second copy.
  const labels = files.flatMap(f => [f.name, f.title || '']).map(s => s.toLowerCase().replace(/[-_ ]/g, ''))
  const present = (id: string, name: string) => files.some(f => f.project_id === id)
    || labels.some(s => s.startsWith(name.toLowerCase()))
  const renderer = mods.some(m => m.renderer && present(m.id, m.name))
    || labels.some(s => /^(?:optifine|optifabric|rubidium|magnesium|vulkanmod|canvasrenderer)/.test(s))
  return mods.filter(m => m.loaders.includes(loader) && !present(m.id, m.name) && !(renderer && m.renderer))
}

export function boostRelease(versions: MrVersion[], id: string, game: string, loader: string) {
  return versions.filter(v => v.project_id === id && v.version_type === 'release'
    && v.game_versions.includes(game) && v.loaders.includes(loader) && v.files.length)
    .sort((a, b) => b.date_published.localeCompare(a.date_published))[0]
}

export async function boost(profile: Profile, report: (line: string) => void) {
  const loader = loaderId(profile)
  if (!boostPlan(loader, []).length) return report(t('Для модов нужен загрузчик'))
  const check = await checkBuild(profile.name)
  if (check.locked) return report(t('Автор запретил добавлять моды'))
  if (check.issues.length) return report(t('Запуску мешают моды') + ' · ' + t('Проверка сборки'))
  const plan = boostPlan(loader, await listContent(profile.name, 'mod'))
  if (!plan.length) return report(t('Нет модов для добавления'))
  // Resolve independently, but never race writes to the profile manifest.
  const results = await Promise.allSettled(plan.map(async m => boostRelease(
    await mrVersions(m.id, { gameVersion: profile.version, loader }), m.id, profile.version, loader)))
  for (const [i, result] of results.entries()) {
    const mod = plan[i]
    try {
      if (result.status === 'rejected') throw result.reason
      if (!result.value) {
        report(mod.name + ' · ' + t('Нет совместимой версии'))
        continue
      }
      const installed = await installVersion(mod.id, result.value.id, profile.name, 'mod', false)
      report(installed.file ? t('Установлено: {file}', { file: installed.file }) : mod.name + ' · ' + t('Нет совместимой версии'))
      if (installed.warning) report(installed.warning)
    } catch (e) {
      report(mod.name + ' · ' + errorText(e))
    }
  }
}

export function Boost({ profile, disabled, busy, onBusy }: {
  profile: Profile, disabled: boolean, busy: boolean, onBusy: (next: boolean) => void
}) {
  const [lines, setLines] = useState<string[] | null>(null)
  const run = async () => {
    if (busy || disabled) return
    setLines([])
    onBusy(true)
    const report = (line: string) => setLines(prev => [...(prev || []), line])
    try { await boost(profile, report) } catch (e) { report(errorText(e)) }
    finally { onBusy(false) }
  }
  const names = boostPlan(loaderId(profile), []).map(m => m.name).join(', ')
  const hint = names ? t('Установить моды для оптимизации') + ' · ' + names : t('Для модов нужен загрузчик')
  return <>
    <button className="tool-btn" disabled={disabled || busy} title={hint} onClick={() => void run()}>
      <IconDownload size={16}/>Nyx Boost
    </button>
    {lines && <Modal title={'Nyx Boost · ' + profile.name} onClose={() => { if (!busy) setLines(null) }}>
      <div className="build-check" role="status">
        <strong>{profile.version} · {loaderId(profile)}</strong>
        <p>{t('Подбор по версии игры и загрузчику без сбора характеристик ПК.')}</p>
        {names && <small>{names}</small>}
        {lines.map((line, i) => <div key={i} className="build-check-issue">{line}</div>)}
        {busy && <div><Spinner/> {t('Загрузка…')}</div>}
        <button className="btn" disabled={busy} onClick={() => setLines(null)}>{t('Закрыть')}</button>
      </div>
    </Modal>}
  </>
}
