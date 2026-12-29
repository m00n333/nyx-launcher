import { expect, test } from 'bun:test'
import { normalizeHome } from '../src/screens/HomeWidgets'
import { clockParts, monthGrid, optionsFor, resize, zoneName } from '../src/screens/widgetModel'

test('0.2.6 layout preserves hidden controls and order, new widgets opt in', () => {
  const saved = ['links', 'time', 'play','shelf','mods','servers'].map(id => ({id,visible:id==='links',wide:true}))
  const result = normalizeHome(saved)
  expect(result.slice(3)).toEqual(saved)
  expect(result.slice(0,3).map(row => row.visible)).toEqual([false,false,false])
  expect(normalizeHome(JSON.parse(JSON.stringify(result)))).toEqual(result)
})

test('fixed zones cross midnight without using the local time zone', () => {
  const east = clockParts(Date.UTC(2026, 11, 31, 21, 40), 'UTC+05:45')
  expect(east.hour).toBe(3)
  expect(east.minute).toBe(25)
  expect(east.date.toISOString().slice(0,10)).toBe('2027-01-01')
  expect(clockParts(Date.UTC(2027,0,1,1,10),'UTC-03:30').hour).toBe(21)
  expect(clockParts(Date.UTC(2027,0,1),'UTC').hour).toBe(0)
  expect(zoneName('UTC+14:30')).toBe('UTC')
  expect(zoneName('NoSuch/Zone')).toBe('UTC')
})

test('city zones honor DST and calendar weeks start on Monday', () => {
  expect(zoneName('Europe/Paris')).toBe('Europe/Paris')
  expect(clockParts(Date.UTC(2026, 0, 1), 'Europe/Paris').hour).toBe(1)
  expect(clockParts(Date.UTC(2026, 6, 1), 'Europe/Paris').hour).toBe(2)
  expect(monthGrid(new Date(Date.UTC(2024,1,29)))).toEqual({offset:3,length:29})
  expect(monthGrid(new Date(Date.UTC(2023,0,1)))).toEqual({offset:6,length:31})
})

test('eight resize handles, minimum size and square photos', () => {
  const start = {width:300, height:200}
  for (const e of ['n','ne','e','se','s','sw','w','nw']) {
    const next = resize('clock',start,e,30,20)
    expect(next.width).toBe(300 + (e.includes('w') ? -30 : e.includes('e') ? 30 : 0))
    expect(next.height).toBe(200 + (e.includes('n') ? -20 : e.includes('s') ? 20 : 0))
  }
  expect(resize('clock', start, 'nw', 999, 999)).toEqual({width:164,height:112})
  expect(resize('photo',start,'s',0,50)).toEqual({width:350,height:350})
})

test('corrupted settings cannot inject remote images or CSS', () => {
  const opts = optionsFor('photo', {image:'https://example.org/a.png', background:'url(https://example.org)',radius:90,focus:-2})
  expect(opts.image).toBe('')
  expect(opts.background).toBe('')
  expect(opts.radius).toBe(50)
  expect(opts.focus).toBe(0)
  expect(optionsFor('clock',{face:'invalid',weight:NaN}).face).toBe('Nyx')
  expect(optionsFor('photo',{image:'data:image/webp;base64,AAAA'}).image).toBeTruthy()
})

import { findZones } from '../src/screens/ZonePicker'
import { place, position, rowKey, snapAxis } from '../src/screens/WidgetBoard'

test('multiple photos and clocks survive reload without duplicating unrelated widgets', () => {
  const saved = normalizeHome([
    {id:'clock',visible:true,options:{background:'#112233',zone:'Asia/Tokyo'}},
    {id:'clock',key:'clock-2',visible:true,options:{face:'Glass',opacity:45,zone:'Europe/Moscow'}},
    {id:'clock',key:'clock-2'}, {id:'photo',visible:true,options:{radius:50}},
    {id:'photo',key:'photo-2',visible:true,options:{radius:0}}, {id:'time',key:'photo-3'},
  ])
  expect(saved).toHaveLength(11)
  expect(saved[0].options.background).toBe('')
  expect(saved[1].options.opacity).toBe(45)
  expect(saved[1].options.face).toBe('Glass')
  expect(saved[2].options.radius).toBe(50)
  expect(saved[3].options.radius).toBe(0)
  const moved = place(place(saved, 'clock-2', 187, 452), 'photo-2', 12, 45)
  expect(moved[0].point).toBeUndefined()
  expect(moved[1].point).toEqual({x:187,y:452,layer:1})
  expect(moved.find(r=>rowKey(r)==='photo-2').point.layer).toBe(2)
  expect(normalizeHome(JSON.parse(JSON.stringify(moved)))).toEqual(moved)
})

test('drag data is bounded and invalid records cannot inject styles', () => {
  expect(position({x:NaN,y:0,layer:1})).toBeUndefined()
  expect(position({x:-2,y:100000,layer:9999})).toEqual({x:0,y:12000,layer:999})
  expect(optionsFor('clock',{opacity:0}).opacity).toBe(15)
})

test('manual time zone search supports cities and fractional UTC offsets', () => {
  expect(findZones('моск')).toContain('Europe/Moscow')
  expect(findZones('New York')).toContain('America/New_York')
  expect(findZones('UTC+5:45')).toEqual(['UTC+05:45'])
  expect(findZones('СПБ')).toContain('Europe/Moscow')
  expect(findZones('nothingmatches')).toEqual([])
})

test('a pinned tile keeps its saved coordinates, including after reload', () => {
  const rows = normalizeHome([{id:'clock',visible:true,locked:true,point:{x:80,y:20,layer:1}},
    {id:'photo',visible:true,locked:'false'}])
  expect(place(rows,'clock',400,50)).toBe(rows)
  expect(normalizeHome(JSON.parse(JSON.stringify(rows)))[0].locked).toBe(true)
  expect(rows[1].locked).toBeUndefined()
})

test('drag guides snap to the nearest edge or center within six pixels and respect bounds', () => {
  expect(snapAxis(54,100,300,[49,105])).toEqual({offset:55,guide:105})
  expect(snapAxis(194,100,300,[300])).toEqual({offset:200,guide:300})
  expect(snapAxis(193,100,300,[300]).guide).toBeUndefined()
  expect(snapAxis(301,100,300,[302]).offset).toBe(300)
  expect(snapAxis(54,100,300,[]).offset).toBe(54)
})
