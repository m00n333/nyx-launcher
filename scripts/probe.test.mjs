import { expect, test } from 'bun:test'
import { isolate } from '../src/probe.ts'

const files = [['a', []], ['b', []], ['c', []], ['d', []]]
test('finds a conflict spanning both halves', async () => {
  const tested = new Set()
  expect(await isolate(files, async s => {
    const key = [...s].sort().join(',')
    expect(tested.has(key)).toBe(false)
    tested.add(key)
    return s.has('a') && s.has('d')
  })).toEqual(['a', 'd'])
})
test('keeps dependencies and terminates with cycles', async () => {
  const graph = [['a', ['b']], ['b', ['c']], ['c', ['b']], ['d', []]]
  const result = await isolate(graph, async s => {
    if (s.has('a')) expect(s.has('b') && s.has('c')).toBe(true)
    return s.has('a')
  })
  expect(result).toEqual(['a', 'b', 'c'])
})
test('distinguishes no reproduction from failure without mods', async () => {
  expect(await isolate(files, async () => false)).toBeNull()
  expect(await isolate(files, async () => true)).toEqual([])
})
