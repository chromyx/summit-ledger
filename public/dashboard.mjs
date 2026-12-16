import { CATEGORIES, INCOME_SOURCES, OPENING_MONTH, PAYCHECKS, monthEnd, summarize, today } from './ledger.mjs'
import { parseReceipt, scanReceipt } from './receipt.mjs'

const app = document.querySelector('#app')
const modal = document.querySelector('#modal')
const announcement = document.querySelector('#announcement')
const money = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 })
const fmt = (n, currency = 'ALL') => currency === 'EUR' ? '€' + money.format(n) : money.format(n) + ' ALL'
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const monthTitle = value => new Date(value + '-01T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const options = items => items.map(item => '<option>' + esc(item) + '</option>').join('')
const icon = (body) => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'
const icons = {
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  scan: icon('<path d="M8 4H5a1 1 0 0 0-1 1v3m12-4h3a1 1 0 0 1 1 1v3m0 8v3a1 1 0 0 1-1 1h-3m-8 0H5a1 1 0 0 1-1-1v-3M7 12h10"/>'),
  income: icon('<path d="M12 4v11m-4-4 4 4 4-4M5 16v4h14v-4"/>'),
  lock: icon('<rect x="5.5" y="10" width="13" height="10" rx="2"/><path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3M12 14v2"/>')
}
let rows = []
let opening = null
let month = today().slice(0, 7)

document.querySelector('#logout').hidden = location.hostname === '127.0.0.1'

async function request(entry) {
  const response = await fetch('/api', {
    method: entry ? 'POST' : 'GET',
    headers: { 'X-Summit': '1', 'Content-Type': 'application/json' },
    body: entry ? JSON.stringify({ version: rows.length, entry }) : undefined
  })
  if (response.status === 401) location.reload()
  const data = await response.json()
  if (response.status === 409) {
    await request()
    render()
  }
  if (!response.ok) throw new Error(typeof data === 'string' ? data : 'Could not save your entry.')
  rows = data.rows
  opening = data.opening
}

function render() {
  const value = summarize(rows, month, opening ?? undefined)
  const currentMonth = today().slice(0, 7)
  const percent = Math.min(100, Math.round(100 * value.allowanceSpent / (value.planned || 1)))
  const readOnly = value.closed
  const entryRows = value.entries.map(entry => `
    <li class="entry">
      <span class="entry-icon ${entry.type === 'Income' ? 'positive' : ''}" aria-hidden="true">${entry.type === 'Income' ? '↙' : '↗'}</span>
      <div class="entry-label"><strong>${esc(entry.note || entry.category)}</strong>
        <small>${esc(entry.note ? entry.category + ' · ' : '')}${new Date(entry.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small>
      </div>
      <div class="entry-amount"><strong>${entry.type === 'Income' ? '+' : '−'}${fmt(entry.n, entry.currency)}</strong>
        ${entry.currency === 'EUR' ? '<small>' + fmt(entry.all) + '</small>' : ''}
      </div>
      ${readOnly ? '' : '<button class="correct quiet" data-act="correct" data-ref="' + entry.id + '" aria-label="Correct ' + esc(entry.note || entry.category) + '">···</button>'}
    </li>`).join('')
  const savingsRows = value.contributions.toReversed().map(entry => `
    <div class="stat"><span>${esc(entry.note || entry.date)}</span><strong>${fmt(entry.n)}</strong>
      ${readOnly ? '' : '<button class="correct quiet" data-act="correct" data-ref="' + entry.id + '" aria-label="Correct Austria contribution">···</button>'}
    </div>`).join('')
  const closeStatus = readOnly
    ? `<p>Month closed${value.extra ? ' · ' + fmt(value.extra) + ' added to Austria' : ''}</p>${value.closeNote ? '<p class="close-note">' + esc(value.closeNote) + '</p>' : ''}`
    : month < currentMonth ? '<button class="quiet" data-act="close">Close month →</button>' : '<p>Close the month from the 1st of next month.</p>'

  app.innerHTML = `
    <div class="page-title">
      <div><h1>Monthly spending</h1><p>${monthTitle(month)}</p></div>
      <label class="month-control"><span class="sr-only">Reporting month</span>
        <input id="month" type="month" min="${OPENING_MONTH}" max="${currentMonth}" value="${month}">
      </label>
    </div>
    <div class="layout">
      <div class="main-column">
        <section class="allowance" aria-labelledby="allowance-title">
          <h2 id="allowance-title">${value.available < 0 ? 'Spent ahead of income' : 'Available to spend'}</h2>
          <div class="hero-amount">${money.format(Math.abs(value.available))} <span>ALL</span></div>
          <div class="meter" aria-hidden="true"><span style="width:${percent}%"></span></div>
          <div class="meter-info"><span>${fmt(value.allowanceSpent)} spent</span>
            <span>${fmt(Math.abs(value.plannedLeft))} ${value.plannedLeft < 0 ? 'over plan' : 'left in plan'}</span></div>
          <p>Planned allowance ${fmt(value.planned)} after both paychecks.${value.reserved ? ' ' + fmt(value.reserved) + ' reserved for Austria.' : ''}</p>
        </section>
        <div class="actions" aria-label="Log a transaction">
          <button class="primary" data-act="expense" ${readOnly ? 'disabled' : ''}>${icons.plus} Add expense</button>
          <button data-act="scan" ${readOnly ? 'disabled' : ''}>${icons.scan} Scan receipt</button>
          <button data-act="income" ${readOnly ? 'disabled' : ''}>${icons.income} Add income</button>
        </div>
        <section class="paper activity" aria-labelledby="activity-title">
          <div class="panel-head"><h2 id="activity-title">Activity</h2><span>${value.entries.length} ${value.entries.length === 1 ? 'entry' : 'entries'}</span></div>
          ${entryRows ? '<ul>' + entryRows + '</ul>' : '<div class="empty">No income or expenses logged this month.</div>'}
        </section>
      </div>
      <aside>
        <section class="paper austria" aria-labelledby="austria-title">
          <div class="panel-head"><h2 id="austria-title">Austria savings</h2><span class="lock-icon">${icons.lock}</span></div>
          <div class="balances"><strong>${fmt(value.lockedAll)}</strong><strong>${fmt(value.lockedEur, 'EUR')}</strong></div>
          ${opening ? '' : '<p class="form-tip">Starting balance awaits setup.</p>'}
          <div class="stat"><span>Contributed this month</span><strong>${fmt(value.locked)}</strong></div>
          <div class="stat"><span>Monthly goal</span><strong>${value.target ? fmt(value.target) : 'None set'}</strong></div>
          ${readOnly ? '' : '<div class="savings-actions"><button data-act="goal">Edit goal</button><button data-act="contribute">Log contribution</button></div>'}
          ${savingsRows ? '<details class="savings-history"><summary>Contributions</summary>' + savingsRows + '</details>' : ''}
        </section>
        <section class="paper month-summary" aria-labelledby="month-title">
          <div class="panel-head"><h2 id="month-title">Month summary</h2></div>
          <div class="stat"><span>Income logged</span><strong>${fmt(value.income)}</strong></div>
          <div class="stat"><span>Expenses logged</span><strong>${fmt(value.spent)}</strong></div>
          ${value.extra ? '<div class="stat"><span>Extra to Austria</span><strong>' + fmt(value.extra) + '</strong></div>' : ''}
          <div class="month-status">${closeStatus}</div>
        </section>
      </aside>
    </div>`
}

function openForm(action, id) {
  const value = summarize(rows, month, opening ?? undefined)
  if (value.closed) return
  const expense = action === 'expense' || action === 'scan'
  const income = action === 'income'
  const close = action === 'close'
  const goal = action === 'goal'
  const contribute = action === 'contribute'
  const correction = [...value.entries, ...value.contributions].find(entry => entry.id === id)
  const title = expense ? 'Add expense' : income ? 'Add income' : close ? 'Close ' + monthTitle(month)
    : goal ? 'Monthly Austria goal' : contribute ? 'Log Austria contribution' : 'Reverse entry'
  const defaultDate = month < today().slice(0, 7) ? monthEnd(month) : today()
  const lastAvailable = Math.max(0, value.unspent)
  const scanFields = expense ? `
    <div class="scan-tools">
      <button type="button" id="pick-receipt">${icons.scan} Choose receipt photo</button>
      <input type="file" id="receipt-file" accept="image/*" hidden>
      <p id="scan-status" role="status"></p>
      <details id="receipt-text" hidden><summary>Read receipt text</summary><pre></pre></details>
    </div>` : ''
  const transaction = `
    ${income ? '<div class="presets">' + Object.entries(PAYCHECKS).map(([name, amount]) =>
      '<button type="button" data-pay="' + esc(name) + '">' + esc(name) + ' · ' + fmt(amount) + '</button>').join('') + '</div>' : ''}
    <div class="form-row">
      <label>Amount<input name="n" type="number" inputmode="decimal" min="0.01" max="1000000000" step="0.01" placeholder="0.00" required ${action === 'expense' ? 'autofocus' : ''}></label>
      <label>Currency<select name="currency"><option>ALL</option><option>EUR</option></select></label>
    </div>
    <label id="equivalent" hidden>Equivalent in ALL<input name="all" type="number" inputmode="decimal" min="0.01" max="1000000000" step="0.01" disabled></label>
    <div class="form-row equal">
      <label>${income ? 'Source' : 'Category'}<select name="category">${options(income ? INCOME_SOURCES : CATEGORIES)}</select></label>
      <label>Date<input name="date" type="date" min="${OPENING_MONTH}-01" max="${today()}" value="${defaultDate}" required></label>
    </div>`
  const closeFields = `
    <div class="stat"><span>Income</span><strong>${fmt(value.income)}</strong></div>
    <div class="stat"><span>Expenses</span><strong>${fmt(value.spent)}</strong></div>
    <div class="stat"><span>Austria this month</span><strong>${fmt(value.locked)}</strong></div>
    <div class="stat"><span>${value.available < 0 ? 'Overspent' : 'Left to decide'}</span><strong>${fmt(Math.abs(value.available))}</strong></div>
    ${value.locked < value.target ? '<p class="form-tip">Austria contribution is ' + fmt(value.target - value.locked) + ' below the monthly goal.</p>' : ''}
    ${lastAvailable ? '<label>Extra sent to Austria (optional)<input name="extra" type="number" min="0" max="' + lastAvailable + '" step="0.01" inputmode="decimal" placeholder="0 ALL"></label>' : ''}
    <p class="form-tip">Closing freezes your entries for this month.</p>`
  const savingsFields = `
    <label>Amount in ALL<input name="n" type="number" min="${goal ? 0 : 0.01}" max="1000000000" step="0.01" inputmode="decimal" value="${goal ? value.target : ''}" placeholder="0.00" required autofocus></label>
    ${goal ? '<p class="form-tip">Applies from ' + monthTitle(month) + ' onward. Enter 0 to pause the goal.</p>'
      : '<label>Date sent<input name="date" type="date" min="' + OPENING_MONTH + '-01" max="' + today() + '" value="' + defaultDate + '" required></label>'}`

  modal.innerHTML = `<form>
    <div class="panel-head"><h2 id="form-title">${title}</h2><button type="button" id="cancel" class="quiet" aria-label="Cancel">×</button></div>
    ${expense || income ? scanFields + transaction : close ? closeFields : goal || contribute ? savingsFields : '<p>Reverse ' + esc(correction?.note || correction?.category || 'Austria contribution') + ' · ' + fmt(correction?.n ?? 0, correction?.currency) + '?</p>'}
    ${goal ? '' : `<label>${close || contribute ? 'Note (optional)' : correction ? 'Reason (optional)' : 'Description (optional)'}
      <input name="note" maxlength="160" placeholder="${close ? 'e.g. Keeping the rest for travel' : expense ? 'e.g. Groceries' : ''}">
    </label>`}
    <p id="form-error" role="alert"></p>
    <button class="primary save" type="submit">${close ? 'Close month' : correction ? 'Confirm reversal' : expense ? 'Save expense'
      : goal ? 'Save goal' : contribute ? 'Save contribution' : 'Save income'}</button>
  </form>`

  const form = modal.querySelector('form')
  const fields = form.elements
  const button = form.querySelector('.save')
  let saving = false
  form.querySelector('#cancel').onclick = () => { if (!saving) modal.close() }
  modal.oncancel = event => { if (saving) event.preventDefault() }

  function selectCurrency() {
    const foreign = fields.currency.value === 'EUR'
    form.querySelector('#equivalent').hidden = !foreign
    fields.all.disabled = !foreign
    fields.all.required = foreign
  }
  if (income || expense) {
    fields.currency.onchange = selectCurrency
    if (expense) fields.category.value = 'Other'
    for (const preset of form.querySelectorAll('[data-pay]')) {
      preset.onclick = () => {
        fields.category.value = preset.dataset.pay
        fields.n.value = PAYCHECKS[preset.dataset.pay]
        fields.currency.value = 'ALL'
        selectCurrency()
        fields.n.focus()
      }
    }
  }
  if (expense) {
    const picker = form.querySelector('#receipt-file')
    const trigger = form.querySelector('#pick-receipt')
    const status = form.querySelector('#scan-status')
    const details = form.querySelector('#receipt-text')
    trigger.onclick = () => picker.click()
    picker.onchange = async () => {
      const file = picker.files[0]
      if (!file) return
      picker.value = ''
      if (file.size > 20 * 1024 * 1024) {
        status.textContent = 'Choose an image under 20 MB.'
        return
      }
      trigger.disabled = button.disabled = true
      status.textContent = 'Starting receipt scan…'
      details.hidden = true
      try {
        const text = await scanReceipt(file, progress => {
          if (progress.status === 'recognizing text') status.textContent = 'Reading receipt… ' + Math.round(progress.progress * 100) + '%'
        })
        const found = parseReceipt(text)
        details.hidden = !text.trim()
        details.querySelector('pre').textContent = text
        if (found.n !== null) {
          fields.n.value = found.n
          fields.currency.value = found.currency
          fields.all.value = ''
          selectCurrency()
        }
        if (found.date >= OPENING_MONTH + '-01' && found.date <= today()) fields.date.value = found.date
        status.textContent = found.n === null ? 'Check the receipt text and enter the total.' : 'Check the amount and date, then save.'
      } catch {
        status.textContent = 'Could not read this photo. Try a clearer JPG or PNG, or enter the expense manually.'
      } finally {
        trigger.disabled = button.disabled = false
      }
    }
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (saving || button.disabled) return
    const note = fields.note?.value.trim() ?? ''
    const entry = close ? { type: 'Month close', date: monthEnd(month), extra: Number(fields.extra?.value || 0), note }
      : correction ? { type: 'Reverse', date: correction.date, ref: id, note }
      : goal || contribute ? { type: goal ? 'Austria goal' : 'Austria contribution', date: goal ? defaultDate : fields.date.value, n: Number(fields.n.value), note }
      : { type: income ? 'Income' : 'Expense', date: fields.date.value, category: fields.category.value,
          n: Number(fields.n.value), currency: fields.currency.value, all: Number(fields.all.value), note }
    saving = button.disabled = true
    form.querySelector('#form-error').textContent = ''
    try {
      await request(entry)
      month = entry.date.slice(0, 7)
      modal.close()
      render()
      announcement.textContent = close ? 'Month closed.' : correction ? 'Entry reversed.' : 'Entry saved.'
    } catch (error) {
      form.querySelector('#form-error').textContent = error.message
    } finally {
      saving = button.disabled = false
    }
  }
  modal.showModal()
  if (action === 'scan') form.querySelector('#pick-receipt').click()
}

app.addEventListener('click', event => {
  const button = event.target.closest('[data-act]')
  if (!button) return
  if (button.dataset.act === 'retry') load()
  else openForm(button.dataset.act, Number(button.dataset.ref))
})

app.addEventListener('change', event => {
  if (event.target.id !== 'month') return
  const selected = event.target.value
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selected) || selected < OPENING_MONTH || selected > today().slice(0, 7)) {
    event.target.value = month
    return
  }
  month = selected
  render()
  document.querySelector('#month').focus()
})

async function load() {
  try {
    await request()
    render()
  } catch {
    app.innerHTML = '<p role="alert">Could not load your ledger.</p><button data-act="retry">Retry</button>'
  }
}
load()
