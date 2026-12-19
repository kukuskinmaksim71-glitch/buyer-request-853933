import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {filterItems, viewFor} from '../dist/domain.mjs'

const order = JSON.parse(readFileSync(new URL('../dist/materials/order.json', import.meta.url)))
const original = viewFor(order)
const ids = result => result.map(item => item.id)

test('Поиск по названию поставщика и артикулу не зависит от регистра', () => {
  assert.deepEqual(ids(filterItems(original.items, 'all', ' sinikon ')), [1])
  assert.deepEqual(ids(filterItems(original.items, 'all', 'DEMO-009')), [9])
})
test('Поиск с фильтром учитывает обе позиции с тройником', () => {
  assert.deepEqual(ids(filterItems(original.items, 'all', 'тройник')), [5, 10])
  assert.deepEqual(ids(filterItems(original.items, 'pending', 'тройник')), [10])
  assert.deepEqual(ids(filterItems(original.items, 'matched', 'тройник')), [5])
  assert.equal(original.totalKopecks, 13178600)
})
test('Пустой результат поиска не удаляет исходные строки', () => {
  assert.deepEqual(filterItems(original.items, 'all', 'zzzzzzz'), [])
  assert.equal(filterItems(original.items, 'all', '').length, 10)
})
test('Строка без цены определяется по данным, даже если изменился порядок', () => {
  const view = viewFor({...order, items:[...order.items].reverse()})
  assert.equal(view.items[0].status,'pending')
  assert.equal(view.totalKopecks,13178600)
  assert.equal(view.matchedCount,9)
})
test('Сценарий до получения счета не раскрывает артикулы поставщика', () => {
  assert.deepEqual(filterItems(viewFor(order,'received').items,'all','DEMO-'),[])
})
test('Неизвестный сценарий не выдается за исходную заявку', () => {
  assert.throws(()=>viewFor(order,'paid'))
})
