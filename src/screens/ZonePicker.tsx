import { useState } from 'react'
import { getLocale, t } from '../i18n'
import { IconCheck, IconSearch } from '../icons'
import { Modal } from '../ui'
import { zoneName } from './widgetModel'

const cities: Record<string,string> = {
  Moscow:'Москва Санкт-Петербург СПб Питер Казань МСК', Kaliningrad:'Калининград', Samara:'Самара',
  Volgograd:'Волгоград', Saratov:'Саратов', Astrakhan:'Астрахань', Ulyanovsk:'Ульяновск',
  Yekaterinburg:'Екатеринбург Уфа Челябинск Пермь Тюмень', Omsk:'Омск', Novosibirsk:'Новосибирск',
  Krasnoyarsk:'Красноярск', Irkutsk:'Иркутск', Yakutsk:'Якутск', Vladivostok:'Владивосток Хабаровск',
  Magadan:'Магадан', Sakhalin:'Сахалин', Kamchatka:'Камчатка', Anadyr:'Анадырь', Tomsk:'Томск', Barnaul:'Барнаул',
  Chita:'Чита', Novokuznetsk:'Новокузнецк', Kirov:'Киров', Minsk:'Минск Беларусь', Almaty:'Алматы Астана Казахстан',
  Tashkent:'Ташкент', Bishkek:'Бишкек', Yerevan:'Ереван', Baku:'Баку', Tbilisi:'Тбилиси', Kiev:'Киев Київ Kyiv',
  Kyiv:'Київ Киев Kiev', Riga:'Рига', Vilnius:'Вильнюс', Tallinn:'Таллин', London:'Лондон', Paris:'Париж',
  Berlin:'Берлин', Warsaw:'Варшава', Madrid:'Мадрид', Rome:'Рим', Helsinki:'Хельсинки', Istanbul:'Стамбул',
  Tokyo:'Токио', Shanghai:'Шанхай Пекин', Seoul:'Сеул', Dubai:'Дубай', New_York:'Нью-Йорк',
  Los_Angeles:'Лос-Анджелес', Chicago:'Чикаго', Toronto:'Торонто', Sydney:'Сидней', Bangkok:'Бангкок',
}
const fixed = ['UTC']
for (let m=-720; m<=840; m+=15) {
  if (!m) continue
  const n=Math.abs(m)
  fixed.push('UTC'+(m<0?'-':'+')+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'))
}
const intl = Intl as typeof Intl & { supportedValuesOf?: (field:'timeZone') => string[] }
const named = intl.supportedValuesOf?.('timeZone') ?? Object.keys(cities).flatMap(city =>
  ['Europe','Asia','America','Australia'].map(region => region+'/'+city).filter(z=>zoneName(z)!=='UTC'))
const city = (zone:string) => zone.split('/').pop()!
const clean = (s:string) => s.toLowerCase().replace(/ё/g,'е').replace(/[_\s]/g,'')
const entries = [...named,...fixed].map(z=>({z,text:clean(z+' '+(cities[city(z)]||''))}))

export function zoneLabel(zone:string) {
  const local = getLocale()==='ru' && cities[city(zone)]?.split(' ')[0]
  return local || city(zone).replace(/_/g,' ')
}
export function findZones(input:string) {
  const q=clean(input).replace(/^((?:utc)?[+-])(\d)(?=:|$)/,'$10$2')
  return entries.filter(item=>item.text.includes(q)).map(item=>item.z)
}

export function ZonePicker({value, choose, close}: {value:string, choose:(z:string)=>void, close:()=>void}) {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const zones = query.trim() ? findZones(query) : [...new Set([value,'UTC',...named,...fixed])]
  return <Modal title={t('Часовой пояс')} onClose={close}>
    <div className="zone-find">
      <IconSearch size={16}/>
      <input autoFocus className="input" type="search" value={query} aria-label={t('Найти')}
        placeholder={t('Найти')+' · '+zoneLabel('Europe/Moscow')+', Tokyo, UTC+03'}
        onChange={e=>{setQuery(e.target.value); setCursor(0)}}
        onKeyDown={e=>{
          if(e.key==='Escape'){e.stopPropagation();close()}
          if(e.key==='Enter' && zones[cursor]) choose(zones[cursor])
          if((e.key==='ArrowDown'||e.key==='ArrowUp') && zones.length){
            e.preventDefault()
            const i=Math.min(zones.length-1,Math.max(0,cursor+(e.key==='ArrowDown'?1:-1)))
            setCursor(i)
            document.getElementById('zone-'+i)?.scrollIntoView({block:'nearest'})
          }
        }}/>
    </div>
    <div className="zone-results" key={query}>
      {!zones.length && <p>{t('Ничего не найдено')}</p>}
      {zones.map((z,i)=><button id={'zone-'+i} key={z} className={cursor===i?'current':''}
        aria-pressed={value===z} onClick={()=>choose(z)}>
        <strong>{zoneLabel(z)}</strong>{z.includes('/') && <small>{z.replace(/_/g,' ')}</small>}
        {value===z && <IconCheck size={16}/>}
      </button>)}
    </div>
  </Modal>
}
