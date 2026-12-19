import {viewFor, filterItems, scenarios} from './domain.mjs'

const $ = id => document.getElementById(id)
const safe = value => String(value).replace(/[&<>"']/g, ch =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]))
const rubles = new Intl.NumberFormat('ru-RU', {style:'currency', currency:'RUB', minimumFractionDigits:0, maximumFractionDigits:2})
const money = n => rubles.format(n / 100)
const paths = {
  check:'M5 12l4 4L19 6', down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  building:'M3 21h18M5 21V4h10v17M15 10h5v11M8 8h1m2 0h1m-4 4h1m2 0h1m-4 4h1m2 0h1',
  right:'M8 5l7 7-7 7', clock:'M12 3a9 9 0 1 0 .1 0M12 7v5l3 2'
}
function icon(name, size=18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}

let order, view, group = 'all'
const stageTitles = ['Получена', 'Подбор', 'Счет готов', 'Сверка', 'К отгрузке']
const messages = {
  received: ['Заявка поступила. Менеджер проверит список и начнет подбор.', 'Действий не требуется.'],
  sourcing: ['Менеджер сверяет запрос с товарами поставщика. Цены появляются по мере подбора.', 'Дождитесь подготовки счета.'],
  invoice: ['Счет на подобранные товары уже доступен. По оставшейся позиции менеджер уточняет предложение.', 'Сейчас от вас ничего не требуется.'],
  review: ['Проверьте названия, количество и сроки по предложенным товарам. Если есть расхождения, сообщите менеджеру.', 'После согласования и подтверждения оплаты начнется подготовка к отгрузке.']
}

function showProgress(key) {
  const count = view.matchedCount
  const idx = scenarios.indexOf(key)
  const pending = view.items.filter(row => row.status === 'pending')
  const [now, action] = messages[key]
  const steps = stageTitles.map((label, index) => {
    const current = index === idx
    return `<li class="${current?'here':index<idx?'done':''}" ${current?'aria-current="step"':''}>
      <span>${index<idx?icon('check',15):index+1}</span>${label}</li>`
  }).join('')
  const remaining = pending.length===1 ? safe(pending[0].clientName)+' · '+pending[0].quantity+' '+safe(pending[0].unit) : pending.length+' из '+view.items.length
  $('progress').innerHTML = `<ol class="steps" aria-label="Этапы заявки">${steps}</ol>
    <h2>${key==='received'?'Заявка получена':key==='review'?'Проверьте предложение':'Подобрано '+count+' из '+view.items.length+' позиций'}</h2>
    <p>${now} ${action}</p>
    <button class="jump" id="jump">${icon('clock',17)}<span>${key==='received'?'Ожидают подбора':'В подборе'} · ${remaining}</span></button>`
  $('jump').onclick = () => {
    setGroup('pending', true)
    $('items').focus({preventScroll:true})
    $('items').scrollIntoView({block:'start'})
  }
}

function showBill() {
  const {hasInvoice, totalKopecks, matchedCount, paymentStatus} = view
  const title = hasInvoice ? 'Счет № '+safe(order.invoice.number) : 'Оценка стоимости'
  const amount = totalKopecks===null ? 'Цена уточняется' : money(totalKopecks)
  const note = matchedCount ? 'За '+matchedCount+' из '+view.items.length+' позиций. После подбора '+(matchedCount===view.items.length-1?'последней позиции':'остальных товаров')+' итог может измениться.' : 'Сумма появится, когда поставщик подберет товары.'
  const link = invoiceUrl(order.invoice.filename)
  $('bill').innerHTML = `<div class="billTitle"><b>${title}</b><span class="tag ${hasInvoice?'unpaid':''}">${paymentStatus==='unpaid'?'Не оплачено':'Нет счета'}</span></div>
    <div class="amount">${amount}</div><p>${note}</p>
    ${hasInvoice ? `<div class="downloads"><a class="primary" href="${link}" download="${safe(order.invoice.filename)}">${icon('down',20)}Скачать счет PDF</a>
      <a class="preview" title="Открыть PDF" aria-label="Открыть счет PDF в новой вкладке" href="${link}" target="_blank" rel="noopener">${icon('eye',21)}</a></div>
      <small>Учебный счет. Не для оплаты.</small>` :
      '<div class="waiting">Счет появится после подготовки предложения.</div>'}`
}

function invoiceUrl(filename) {
  return './materials/' + encodeURIComponent(filename)
}

function cell(label, content, cls) {
  return `<td class="${cls}"><span class="mobileLabel">${label}</span>${content}</td>`
}

function rowHTML(row) {
  const pending = row.status==='pending'
  const pendingText = view.matchedCount ? 'В подборе' : 'Ожидает подбора'
  const offer = pending ? `<span class="tag pending">${icon('clock',15)} ${pendingText}</span>` :
    `<b>${safe(row.supplierName)}</b><small>${safe(row.supplierSku)}</small>`
  const noPrice = '<span class="unknown">Уточняется</span>'
  return `<tr class="${pending?'pendingRow':''}"><td class="index">${row.id}</td>
    ${cell('Ваш запрос',safe(row.clientName),'request')}
    ${cell('Предложение поставщика',offer,'offer')}
    ${cell('Количество',row.quantity+'&nbsp;'+safe(row.unit),'qty')}
    ${cell('Цена за шт.',pending?noPrice:money(row.unitPriceKopecks),'price')}
    ${cell('Сумма',pending?noPrice:money(row.lineTotalKopecks),'sum')}
    ${cell('Отгрузка',safe(row.shippingEta || 'Уточняется'),'eta')}</tr>`
}

function drawTable() {
  const lines = filterItems(view.items, group, $('query').value)
  $('feedback').textContent='Найдено позиций: '+lines.length
  $('list').innerHTML = lines.length ? `<table aria-label="Товары по заявке">
    <thead><tr><th>№</th><th>Ваш запрос</th><th>Предложение поставщика</th><th>Кол-во</th><th>Цена за шт.</th><th>Сумма</th><th>Отгрузка</th></tr></thead>
    <tbody>${lines.map(rowHTML).join('')}</tbody></table>
    <div class="summary"><span>Показано ${lines.length} из ${view.items.length}</span>
    <span>${view.totalKopecks===null?'Итог пока не определен':(view.hasInvoice?'Сумма счета':'Оценено на')+' <strong>'+money(view.totalKopecks)+'</strong>'}</span></div>` :
    '<div class="empty"><b>Подходящих позиций нет</b><button id="clear">Сбросить фильтры</button></div>'
  if ($('clear')) $('clear').onclick = () => {setGroup('all', true); $('query').focus()}
}

function setGroup(next, clearSearch=false) {
  group = next
  if (clearSearch) $('query').value = ''
  for (const btn of $('filters').querySelectorAll('button')) btn.setAttribute('aria-pressed',String(btn.dataset.group===group))
  drawTable()
}

function changeScenario(key) {
  view = viewFor(order, key)
  $('banner').hidden = key==='invoice'
  $('banner').innerHTML = 'Демонстрация этапа. Исходная заявка не меняется. <button id="reset">Вернуть исходный вид</button>'
  $('reset').onclick = () => { $('scenario').value='invoice'; changeScenario('invoice'); $('scenario').focus() }
  showProgress(key)
  showBill()
  const n = view.items.length, m = view.matchedCount
  $('filters').innerHTML = [['all','Все',n],['matched','Подобрано',m],['pending',m?'В подборе':'Ожидают',n-m]]
    .map(([k,t,count])=>`<button data-group="${k}">${t} <span>${count}</span></button>`).join('')
  setGroup('all',true)
}

async function loadOrder() {
  const response = await fetch('./materials/order.json')
  if (!response.ok) throw new Error('Нет данных заявки')
  return response.json()
}

async function start() {
  try {
    order = await loadOrder()
    changeScenario('invoice')
    $('number').textContent = 'Заявка №'+order.number
    document.title = $('number').textContent + ' | Кабинет покупателя'
    $('payer').innerHTML = icon('building')+`<span>${safe(order.payer.name)}</span><b>Реквизиты</b>`+icon('right',15)
    const p = order.payer
    $('payerInfo').innerHTML = [['Плательщик',p.name], ['ИНН',p.inn], ['КПП',p.kpp], ['Адрес',p.address], ['Электронная почта',p.email]]
      .map(([label,v])=>`<div><dt>${label}</dt><dd>${safe(v)}</dd></div>`).join('')
    $('payer').onclick = () => $('details').showModal()
    $('scenario').value = 'invoice'
    $('scenario').disabled = false
    $('scenario').onchange = e => changeScenario(e.target.value)
    $('filters').onclick = e => {
      const btn = e.target.closest('button[data-group]')
      if (btn) setGroup(btn.dataset.group)
    }
    $('query').oninput = drawTable
    $('startup').hidden = true
    $('cabinet').hidden = false
  } catch {
    $('startup').innerHTML = 'Не удалось прочитать или сверить учебную заявку. <button id="retry">Повторить загрузку</button>'
    $('retry').onclick = start
  }
}
start()
