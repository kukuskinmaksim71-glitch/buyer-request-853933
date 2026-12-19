// Учебная заявка неизменна. Демо может временно скрыть часть предложений,
// но не должно дописывать отсутствующие цены и сроки.
const fields = ['supplierName', 'supplierSku', 'unitPriceKopecks', 'lineTotalKopecks', 'shippingEta']
const text = v => typeof v === 'string' && v.trim().length > 0
const positive = v => Number.isSafeInteger(v) && v > 0

export const scenarios = ['received', 'sourcing', 'invoice', 'review']

export function validateOrder(order) {
  const payer = order?.payer
  if (!Array.isArray(order?.items) || !order.items.length || order.totalCount !== order.items.length ||
      !text(order.number) || !text(payer?.name) || ![payer.inn, payer.kpp, payer.address, payer.email].every(text) ||
      order.currency !== 'RUB' || order.invoice?.isTraining !== true ||
      order.invoice.filename !== 'invoice-demo.pdf' || !text(order.invoice.number) ||
      order.paymentStatus !== 'unpaid') {
    throw new Error('Проверьте реквизиты, состав заявки и учебный счет.')
  }
  let sum = 0, matched = 0
  const ids = new Set()
  for (const row of order.items) {
    if (!positive(row.id) || ids.has(row.id) || !positive(row.quantity) ||
        !text(row.clientName) || !text(row.unit)) {
      throw new Error('Некорректная строка заявки.')
    }
    ids.add(row.id)
    if (row.status === 'pending') {
      if (fields.some(k => row[k] !== null)) throw new Error('Неполное предложение поставщика.')
      continue
    }
    const amount = row.quantity * row.unitPriceKopecks
    if (row.status !== 'matched' || !text(row.supplierName) || !text(row.supplierSku) ||
        !positive(row.unitPriceKopecks) || !positive(amount) || row.lineTotalKopecks !== amount ||
        (row.shippingEta !== null && !text(row.shippingEta))) {
      throw new Error('Проверьте предложение по позиции №' + row.id)
    }
    matched++
    sum += amount
  }
  if (!Number.isSafeInteger(sum) || sum !== order.totalKopecks || matched !== order.processedCount) {
    throw new Error('Сумма или количество позиций расходится с данными заявки.')
  }
  return order
}

export function viewFor(order, key = 'invoice') {
  validateOrder(order)
  if (!scenarios.includes(key)) throw new Error('Неизвестный сценарий.')
  const hasInvoice = key === 'invoice' || key === 'review'
  const limit = hasInvoice ? order.processedCount : key === 'sourcing' ? 3 : 0
  let matchedCount = 0, sum = 0
  const items = order.items.map(row => {
    if (row.status === 'matched' && matchedCount < limit) {
      matchedCount++
      sum += row.quantity * row.unitPriceKopecks
      return {...row}
    }
    const pending = {...row, status: 'pending'}
    for (const field of fields) pending[field] = null
    return pending
  })
  return {
    items, matchedCount, totalKopecks: matchedCount ? sum : null,
    hasInvoice, paymentStatus: hasInvoice ? order.paymentStatus : null
  }
}

export function filterItems(items, group, query) {
  const normalize = value => String(value).trim().toLowerCase().replaceAll('\u0451', 'е')
    .replaceAll('×', 'x').replaceAll('х', 'x').replace(/\s+/gu, ' ')
  const needle = normalize(query)
  return items.filter(row =>
    (group === 'all' || group === row.status) &&
    [row.clientName, row.supplierName, row.supplierSku, '№' + row.id].some(
      value => value && normalize(value).includes(needle)
    ))
}
