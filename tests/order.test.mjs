import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { validateOrder, viewFor } from '../dist/domain.mjs'

const read = name => readFileSync(new URL('../dist/materials/' + name, import.meta.url))
const source = () => JSON.parse(read('order.json').toString('utf8'))
const offerFields = ['supplierName', 'supplierSku', 'unitPriceKopecks', 'lineTotalKopecks', 'shippingEta']

test('Заявка №853933 содержит 10 позиций, 9 подобраны, счет не оплачен', () => {
  const order = source()
  assert.equal(validateOrder(order), order)
  assert.equal(order.number, '853933')
  assert.equal(order.items.length, 10)
  assert.equal(order.processedCount, 9)
  assert.equal(order.paymentStatus, 'unpaid')
  assert.equal(order.invoice.number, 'DEMO-853933')
  assert.equal(order.invoice.isTraining, true)
})

test('Все поля 10 строк JSON совпадают с CSV, включая названия с запятыми', () => {
  const csv = read('positions.csv').toString('utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/)
  const keys = csv.shift().split(',')
  const rows = source().items
  assert.deepEqual([...keys].sort(), Object.keys(rows[0]).sort())
  const quote = value => {
    const text = String(value ?? '')
    return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
  }
  assert.deepEqual(csv, rows.map(row => keys.map(k => quote(row[k])).join(',')))
})

test('Количество × цена совпадает с суммой каждой строки счета и общим итогом 131 786 ₽', () => {
  const order = source()
  const subtotals = order.items.filter(row => row.status === 'matched').map(row => {
    const amount = row.quantity * row.unitPriceKopecks
    assert.equal(amount, row.lineTotalKopecks)
    return amount
  })
  assert.deepEqual(subtotals, [16304, 28960, 4920, 4550, 5880, 3710, 1520, 48700, 17242].map(n => n * 100))
  assert.equal(subtotals.reduce((a, b) => a + b, 0), 13_178_600)
  assert.equal(order.totalKopecks, 13_178_600)
})

test('По умолчанию открывается состояние со счетом, 4 тройника остаются без цены', () => {
  const order = source()
  const view = viewFor(order)
  assert.deepEqual(view, viewFor(order, 'invoice'))
  const pending = view.items.filter(row => row.status === 'pending')
  assert.equal(pending.length, 1)
  assert.equal(pending[0].id, 10)
  assert.equal(pending[0].clientName, 'Тройник DN160/110 45°')
  assert.equal(pending[0].quantity, 4)
  assert.equal(pending[0].unit, 'шт.')
})

test('PDF в проекте побайтно совпадает с учебным счетом', () => {
  const { invoice } = source()
  assert.equal(invoice.filename, 'invoice-demo.pdf')
  const pdf = read(invoice.filename)
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.equal(createHash('sha256').update(pdf).digest('hex'),
    '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd')
})

for (const [key, count, sum, hasInvoice] of [
  ['received', 0, null, false],
  ['sourcing', 3, 5_018_400, false],
  ['invoice', 9, 13_178_600, true],
  ['review', 9, 13_178_600, true],
]) {
  test(key + ' сохраняет заявку, показывает верные предложения, сумму и доступность счета', () => {
    const original = source()
    const view = viewFor(source(), key)
    assert.equal(view.matchedCount, count)
    assert.equal(view.totalKopecks, sum)
    assert.equal(view.hasInvoice, hasInvoice)
    assert.equal(view.paymentStatus, hasInvoice ? 'unpaid' : null)
    assert.equal(view.items.length, 10)
    view.items.forEach((row, i) => {
      const request = original.items[i]
      for (const field of ['id', 'clientName', 'quantity', 'unit']) assert.equal(row[field], request[field])
      assert.equal(row.status, i < count ? 'matched' : 'pending')
      for (const field of offerFields) assert.equal(row[field], i < count ? request[field] : null)
    })
  })
}

test('Переключение сценариев не меняет исходные данные', () => {
  const order = source()
  for (const key of ['invoice', 'review', 'received', 'sourcing', 'invoice']) {
    viewFor(order, key)
    assert.deepEqual(order, source())
  }
})

for (const [error, change] of [
  ['ошибка в 1 копейку в итоге', order => { order.totalKopecks++ }],
  ['подмена количества', order => { order.items[0].quantity++ }],
  ['дублирование номера позиции', order => { order.items[1].id = order.items[0].id }],
  ['пропущенная строка', order => { order.items.pop() }],
  ['подобранный товар без цены', order => { order.items[2].unitPriceKopecks = null }],
  ['ложная нулевая цена позиции в подборе', order => { order.items[9].unitPriceKopecks = 0 }],
]) {
  test('Отклоняется заявка с ошибкой (' + error + ')', () => {
    const order = source()
    change(order)
    assert.throws(() => validateOrder(order))
  })
}
