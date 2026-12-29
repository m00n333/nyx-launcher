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
