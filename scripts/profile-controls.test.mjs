import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JavaChoices, NumberField } from '../src/screens/ProfileControls'

test('Java version selection is exclusive, including automatic detection', () => {
  const versions = [null, 8, 17, 21, 25]
  for (const major of versions) {
    const html = renderToStaticMarkup(createElement(JavaChoices, { major, manual: false, change() {} }))
    const inputs = html.match(/<input[^>]*>/g) ?? []
    expect(inputs).toHaveLength(versions.length)
    expect(inputs.map(input => input.includes('checked'))).toEqual(versions.map(v => v === major))
    expect(html).not.toContain(' disabled=')
  }
})

test('custom Java executable takes precedence over a previously selected version', () => {
  const html = renderToStaticMarkup(createElement(JavaChoices, { major: 21, manual: true, change() {} }))
  expect(html.match(/ disabled=/g)).toHaveLength(5)
  expect(html).not.toContain(' checked=')
})

test('memory controls keep the 256 MB step and cannot decrement below zero', () => {
  const html = renderToStaticMarkup(createElement(NumberField, {
    label: 'RAM', hint: 'Auto', value: 0, step: 256, change() {},
  }))
  expect(html).toContain('step="256"')
  expect(html).toContain('min="0"')
  const buttons = html.match(/<button[^>]*>/g) ?? []
  expect(buttons).toHaveLength(2)
  expect(buttons[0]).toContain('disabled')
  expect(buttons[1]).not.toContain('disabled')
})
