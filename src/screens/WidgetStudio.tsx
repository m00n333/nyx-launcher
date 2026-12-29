import { useRef, useState } from 'react'
import { accentInk, compressImageFile, effectiveColors, loadAppearance } from '../appearance'
import { errorText } from '../api'
import { t } from '../i18n'
import { IconChevronLeft, IconChevronRight, IconUpload } from '../icons'
import { Modal, Spinner, toast } from '../ui'
import { full, normalizeHome, type Row } from './HomeWidgets'
import PersonalTile from './PersonalTile'
import { faces, isTile, type Options, type Tile } from './widgetModel'

function zoneChoices() {
  const values = ['UTC']
  for (let m = -720; m <= 840; m += 15) {
    if (!m) continue
    const n = Math.abs(m)
    values.push('UTC' + (m < 0 ? '-' : '+') + String(Math.floor(n / 60)).padStart(2,'0') + ':' + String(n % 60).padStart(2,'0'))
  }
  const intl = Intl as typeof Intl & { supportedValuesOf?: (field: 'timeZone') => string[] }
  return values.concat(intl.supportedValuesOf?.('timeZone') ?? [
    'America/Los_Angeles','America/New_York','Asia/Almaty','Asia/Tokyo','Asia/Yekaterinburg',
    'Europe/Berlin','Europe/London','Europe/Moscow','Europe/Paris',
  ])
}
const zones = zoneChoices()
type Props = {
  rows: Row[], initial: Tile, labels: Record<Row['id'], string>, save: (rows: Row[]) => void, close: () => void
}

export default function WidgetStudio({rows, initial, labels, save, close}: Props) {
  const [draft, setDraft] = useState(rows)
  const [palette] = useState(() => effectiveColors(loadAppearance()))
  const [selected, select] = useState(initial)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const options = draft.find(r => r.id === selected)!.options!
  function patch(changes: Partial<Options>, id = selected) {
    setDraft(old => old.map(row => row.id === id ? {...row, visible:true, options:{...row.options!, ...changes}} : row))
  }
  function move(i: number, step: number) {
    const copy = draft.slice()
    copy.splice(i + step, 0, ...copy.splice(i, 1))
    setDraft(copy)
  }
  async function upload(image: File) {
    setBusy(true)
    try { patch({image: await compressImageFile(image, 960), focus:50}, 'photo') }
    catch (e) { toast(errorText(e), 'error') }
    finally { setBusy(false) }
  }
  return <Modal title={t('Виджеты')} wide onClose={close} footer={<div className="form-actions">
    <button className="btn" disabled={busy} onClick={() => setDraft(normalizeHome(null))}>{t('Сбросить')}</button>
    <button className="btn" onClick={close}>{t('Отмена')}</button>
    <button className="btn btn-primary" disabled={busy} onClick={() => save(draft)}>{t('Сохранить')}</button>
  </div>}>
    <div className="widget-studio">
      <div className="widget-list">
        {draft.map(({id, visible, wide}, i) => <div key={id} className={'widget-row' + (selected === id ? ' editing' : '')}>
          <input type="checkbox" checked={visible} aria-label={labels[id]} onChange={() => {
            if (isTile(id)) select(id)
            setDraft(draft.map(r => r.id === id ? {...r, visible:!visible} : r))
          }}/>
          <div className="widget-label">
            {isTile(id) ? <button type="button" aria-pressed={selected === id} onClick={() => select(id)}>{labels[id]}</button>
              : <span>{labels[id]}</span>}
            {!full(id) && !isTile(id) && <label><input type="checkbox" disabled={!visible} checked={wide}
              onChange={() => setDraft(draft.map(r => r.id === id ? {...r, wide:!wide} : r))}/>{t('Во всю ширину')}</label>}
          </div>
          <button className="btn btn-sm btn-icon" title={t('Выше')} disabled={!i} onClick={() => move(i,-1)}><IconChevronLeft size={16}/></button>
          <button className="btn btn-sm btn-icon" title={t('Ниже')} disabled={i === draft.length-1} onClick={() => move(i,1)}><IconChevronRight size={16}/></button>
        </div>)}
      </div>
      <section className="widget-inspector">
        <div className="tile-title"><strong>{labels[selected]}</strong><span className="mono">{options.width} × {options.height}</span></div>
        <div className="tile-preview">
          <PersonalTile key={selected} id={selected} options={options} change={patch}/>
        </div>
        {selected === 'clock' && <div className="face-options">
          {faces.map(face => <button key={face} className={'btn btn-sm' + (options.face === face ? ' selected' : '')}
            aria-pressed={options.face === face} onClick={() => patch({face})}>{face}</button>)}
        </div>}
        {selected !== 'photo' ? <>
          <label className="tile-choice">{t('Часовой пояс')}
            <select className="input" value={options.zone} onChange={e => patch({zone:e.target.value})}>
              {zones.map(z => <option key={z} value={z}>{z.replace(/_/g,' ')}</option>)}
            </select>
          </label>
          {selected === 'clock' && <div className="tile-choice">
            <label><input type="checkbox" checked={options.date} onChange={() => patch({date:!options.date})}/>{t('Дата')}</label>
            {options.face !== 'Material You' && <label>{t('Толщина цифр')}
              <input type="range" min={300} max={900} step={50} value={options.weight} onChange={e => patch({weight:+e.target.value})}/>
            </label>}
          </div>}
          <div className="tile-colors">
            <label><input type="color" value={options.ink || (options.background ? accentInk(options.background) : palette.text)} onChange={e => patch({ink:e.target.value})}/>{t('Текст')}</label>
            <label><input type="color" value={options.background || palette.panel} onChange={e => patch({background:e.target.value})}/>{t('Фон окна')}</label>
            <button type="button" className="btn btn-sm" disabled={!options.ink && !options.background}
              onClick={() => patch({ink:'',background:''})}>{t('Сбросить')}</button>
          </div>
        </> : <>
          <div className="widget-links">
            <input ref={file} type="file" accept="image/*" hidden onChange={e => {
              const image = e.target.files?.[0]
              e.target.value = ''
              if (image) void upload(image)
            }}/>
            <button className="btn" disabled={busy} onClick={() => file.current?.click()}>{busy ? <Spinner/> : <IconUpload size={16}/>}{t('Выбрать изображение')}</button>
            {options.image && <button className="btn" disabled={busy} onClick={() => patch({image:''})}>{t('Убрать')}</button>}
          </div>
          <div className="face-options">
            {[0, 16, 50].map((r, i) => <button key={r} className={'btn btn-sm' + ((i === 1 ? options.radius > 0 && options.radius < 50 : options.radius === r) ? ' selected' : '')}
              onClick={() => patch({radius:r})}><i style={{borderRadius:r + '%'}}/>{[t('Квадрат'),t('Скругление'),t('Круг')][i]}</button>)}
          </div>
          <label className="tile-choice">{t('Скругление')} · {options.radius}%
            <input type="range" min={0} max={50} value={options.radius} onChange={e => patch({radius:+e.target.value})}/>
          </label>
          {options.image && <label className="tile-choice">{t('Кадрирование')}
            <input type="range" min={0} max={100} value={options.focus} onChange={e => patch({focus:+e.target.value})}/>
          </label>}
        </>}
      </section>
    </div>
  </Modal>
}
