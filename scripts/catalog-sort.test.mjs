import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CatalogSort } from '../src/screens/CatalogSort'
import { t } from '../src/i18n'

test('catalog sorting displays the current order with an accessible closed menu', () => {
  for (const source of ['Modrinth', 'CurseForge']) {
    const orders = { relevance: 'По релевантности', downloads: 'По скачиваниям', newest: 'Новые', updated: 'Обновлённые' }
    if (source === 'Modrinth') orders.follows = 'По подписчикам'
    for (const [value, label] of Object.entries(orders)) {
      const html = renderToStaticMarkup(createElement(CatalogSort, { source, value, change() {} }))
      expect(html).toContain('aria-haspopup="menu"')
      expect(html).toContain('aria-expanded="false"')
      expect(html).toContain(t('Сортировка') + ', ' + t(label))
      expect(html).not.toContain('role="menuitemradio"')
    }
  }
})
