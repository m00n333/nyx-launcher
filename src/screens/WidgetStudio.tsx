import { useRef, useState } from 'react'
import { accentInk, compressImageFile, effectiveColors, loadAppearance } from '../appearance'
import { errorText } from '../api'
import { t } from '../i18n'
import { IconChevronLeft, IconChevronRight, IconPlus, IconTrash, IconUpload } from '../icons'
import { Modal, Spinner, toast } from '../ui'
import { full, normalizeHome, type Row } from './HomeWidgets'
import PersonalTile from './PersonalTile'
import { rowKey } from './WidgetBoard'
import { ZonePicker, zoneLabel } from './ZonePicker'
import { faces, isTile, optionsFor, type Options, type Tile } from './widgetModel'

function Toggle({active,label,toggle}: {active:boolean,label:string,toggle:()=>void}) {
  return <button role="switch" aria-checked={active} aria-label={label} className="widget-switch" onClick={toggle}><span/></button>
}

function numberOf(row: Row, rows: Row[]) {
  return rows.filter(r=>r.id===row.id).length>1 ? ' '+(row.key?.split('-')[1] || '1') : ''
}

type Props = {
  rows: Row[], initial: string, labels: Record<Row['id'], string>, save: (rows: Row[]) => void, close: () => void
}

export default function WidgetStudio({rows, initial, labels, save, close}: Props) {
  const [draft, setDraft] = useState(rows)
  const [palette] = useState(() => effectiveColors(loadAppearance()))
  const [active, select] = useState(initial)
  const [zones, showZones] = useState(false)
  const current = draft.find(r=>rowKey(r)===active)!
  const selected = current.id as Tile
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const options = current.options!
  function patch(changes: Partial<Options>, key = active) {
    setDraft(old => old.map(row => rowKey(row) === key ? {...row, visible:true, options:{...row.options!, ...changes}} : row))
  }
  function add(id:'clock'|'photo') {
    let n=2
    while(draft.some(row=>row.key===id+'-'+n)) n++
    const key=id+'-'+n
    const copy=draft.slice()
    copy.splice(draft.findIndex(r=>r.id===id)+1,0,{id,key,visible:true,wide:false,options:optionsFor(id)})
    setDraft(copy)
    select(key)
  }
  function move(i: number, step: number) {
    const copy = draft.slice()
    copy.splice(i + step, 0, ...copy.splice(i, 1))
    setDraft(copy)
  }
  async function upload(image: File) {
    setBusy(true)
    try { patch({image: await compressImageFile(image, 768), focus:50}, active) }
    catch (e) { toast(errorText(e), 'error') }
    finally { setBusy(false) }
  }
  if (zones) return <ZonePicker value={options.zone} choose={zone=>{patch({zone});showZones(false)}} close={()=>showZones(false)}/>
  return <Modal title={t('Виджеты')} wide onClose={close} footer={<div className="form-actions studio-footer">
    <button className="btn" disabled={busy} onClick={() => {select('clock');setDraft(normalizeHome(null))}}>{t('Сбросить всё')}</button>
    <button className="btn" onClick={close}>{t('Отмена')}</button>
    <button className="btn btn-primary" disabled={busy} onClick={() => save(draft)}>{t('Сохранить')}</button>
  </div>}>
    <div className="widget-studio">
      <div>
        <div className="widget-add">
          {(['clock','photo'] as const).map(id=><button key={id} className="btn btn-sm" disabled={busy}
            onClick={()=>add(id)} aria-label={t('Добавить')+' · '+labels[id]}><IconPlus size={16}/>{labels[id]}</button>)}
        </div>
        <div className="widget-list">
          {draft.map((row,i)=>{
            const {id,visible,wide,locked}=row
            const pin = locked ? t('Открепить') : t('Закрепить')
            const key=rowKey(row), label=labels[id]+numberOf(row,draft)
            return <div key={key} className={'widget-row'+(active===key?' editing':'')}>
              <Toggle active={visible} label={label} toggle={()=>{
                if(isTile(id))select(key)
                setDraft(draft.map(r=>r===row?{...r,visible:!visible}:r))
              }}/>
              <div className="widget-label">
                {isTile(id)? <button aria-pressed={active===key} onClick={()=>select(key)}>
                  {label}
                  {id==='clock' && <small>{row.options!.face} · {zoneLabel(row.options!.zone)}</small>}
                </button> : <span>{label}</span>}
                {!full(id) && !isTile(id) && visible && <button className="wide-option" aria-pressed={wide}
                  onClick={()=>setDraft(draft.map(r=>r===row?{...r,wide:!wide}:r))}>{t('Во всю ширину')}</button>}
              </div>
              <button className="btn btn-ghost btn-sm btn-icon widget-lock" title={pin}
                aria-label={pin+' · '+label} aria-pressed={!!locked}
                onClick={()=>setDraft(draft.map(r=>r===row?{...row,locked:!locked}:r))}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <rect x="5" y="10" width="14" height="11" rx="3"/>
                  <path d={locked?'M8 10V7a4 4 0 0 1 8 0v3':'M8 10V7a4 4 0 0 1 8 0'}/>
                  <path d="M12 14v3"/>
                </svg>
              </button>
              <button className="btn btn-ghost btn-sm btn-icon" title={t('Выше')} disabled={!i || locked || draft[i-1]?.locked} onClick={()=>move(i,-1)}><IconChevronLeft size={16}/></button>
              <button className="btn btn-ghost btn-sm btn-icon" title={t('Ниже')} disabled={i===draft.length-1 || locked || draft[i+1]?.locked} onClick={()=>move(i,1)}><IconChevronRight size={16}/></button>
            </div>
          })}
        </div>
        <button className="btn btn-sm widget-auto" disabled={!draft.some(r=>r.point && !r.locked)}
          onClick={()=>setDraft(draft.map(r=>r.locked ? r : {...r,point:undefined}))}>{t('Сбросить позиции')}</button>
      </div>
      <section className="widget-inspector">
        <div className="tile-title"><strong>{labels[selected]}{numberOf(current,draft)}</strong>
          <span className="mono">{options.width} × {options.height}</span>
          {current.key && <button className="btn btn-sm btn-icon" disabled={busy} title={t('Удалить')} onClick={()=>{
            setDraft(draft.filter(r=>r!==current));select(selected)
          }}><IconTrash size={16}/></button>}
        </div>
        <div className="tile-preview">
          <PersonalTile key={active} id={selected} options={options} change={next=>patch(next)}/>
        </div>
        {selected === 'clock' && <div className="face-options">
          {faces.map(face => <button key={face} className={'btn btn-sm' + (options.face === face ? ' selected' : '')}
            aria-pressed={options.face === face} onClick={() => patch({face})}>{face}</button>)}
        </div>}
        {selected !== 'photo' ? <>
          <button className="zone-open" onClick={()=>showZones(true)}>
            <span>{t('Часовой пояс')}</span><strong>{zoneLabel(options.zone)}</strong><IconChevronRight size={16}/>
          </button>
          {selected === 'clock' && options.face==='Glass' && <label className="tile-choice">
            {t('Прозрачность')} · {100-options.opacity}%
            <input type="range" min={5} max={85} value={100-options.opacity} onChange={e=>patch({opacity:100-Number(e.target.value)})}/>
          </label>}
          {selected === 'clock' && <div className="tile-choice">
            <div className="widget-date"><Toggle active={options.date} label={t('Дата')} toggle={()=>patch({date:!options.date})}/>{t('Дата')}</div>
            {options.face !== 'Material You' && <label>{t('Толщина цифр')}
              <input type="range" min={300} max={900} step={50} value={options.weight} onChange={e => patch({weight:+e.target.value})}/>
            </label>}
          </div>}
          <div className="tile-colors">
            <label><input type="color" value={options.ink || (options.background ? accentInk(options.background) : palette.text)} onChange={e => patch({ink:e.target.value})}/>{t('Текст')}</label>
            {selected==='calendar' && <label><input type="color" value={options.background || palette.panel} onChange={e => patch({background:e.target.value})}/>{t('Фон окна')}</label>}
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
