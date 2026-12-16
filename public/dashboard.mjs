import { AUSTRIA_GOAL_EUR, CATEGORIES, EXTRA_SOURCES, INCOME_SOURCES, OPENING_MONTH, PAYCHECKS, TRAVEL_FUND, monthEnd, round, spendingByCategory, summarize, today } from './ledger.mjs'
import { parseReceipt, scanReceipt } from './receipt.mjs'
import { ILIRIA, exchangeSummary } from './exchange.mjs'

const app = document.querySelector('#app')
const modal = document.querySelector('#modal')
const announcement = document.querySelector('#announcement')
const toast = document.querySelector('#toast')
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
  bonus: icon('<path d="M12 2a10 10 0 0 0 10 10 10 10 0 0 0-10 10A10 10 0 0 0 2 12 10 10 0 0 0 12 2Z"/>'),
  lock: icon('<rect x="5.5" y="10" width="13" height="10" rx="2"/><path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3M12 14v2"/>')
}
let rows = []
let opening = null
let month = today().slice(0, 7)
let toastTimer

document.querySelector('#logout').hidden = location.hostname === '127.0.0.1'

function showToast(message) {
  announcement.textContent = message
  toast.textContent = message
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.hidden = true }, 3200)
}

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
  const exchange = exchangeSummary(value)
  const categories = spendingByCategory(value.entries)
  const currentMonth = today().slice(0, 7)
  const percent = Math.min(100, Math.round(100 * value.spent / (value.planned || 1)))
  const readOnly = value.closed
  const categoryRows = categories.map(([category, total]) => {
    const share = Math.round(100 * total / (value.spent || 1))
    return `<div class="category-row">
      <div class="category-row-top"><span class="category-name">${esc(category)}</span>
        <span class="category-values"><small>${share}%</small><strong>${fmt(total)}</strong></span></div>
      <div class="category-bar" aria-hidden="true"><span style="width:${share}%"></span></div>
    </div>`
  }).join('')
  const signed = (n, currency) => n ? `<span class="${n > 0 ? 'amount-in' : 'amount-out'}">${n > 0 ? '+' : '−'}${fmt(Math.abs(n), currency)}</span>` : ''
  const entryAmount = entry => {
    if (entry.type === 'Balance count') {
      const parts = [signed(entry.change.ALL, 'ALL'), signed(entry.change.EUR, 'EUR')].filter(Boolean)
      return '<strong>' + (parts.join('<br>') || '<span>No change</span>') + '</strong>'
    }
    if (entry.type === 'Fund split') return '<strong class="amount-move">' + fmt(entry.n, entry.currency) + '</strong>'
    const out = entry.type === 'Expense' || (entry.type === 'Adjustment' && entry.direction === 'remove')
    return '<strong>' + signed(out ? -entry.n : entry.n, entry.currency) + '</strong>' + (entry.currency === 'EUR' ? '<small>' + fmt(entry.all) + '</small>' : '')
  }
  const entryRows = value.entries.map(entry => {
    const count = entry.type === 'Balance count'
    const adjust = entry.type === 'Adjustment'
    const out = entry.type === 'Expense' || (adjust && entry.direction === 'remove')
    const label = entry.note || entry.category || (count ? 'Balance updated' : adjust ? (out ? 'Removed from ' : 'Added to ') + 'available ' + entry.currency : 'Moved to funds')
    const mark = entry.type === 'Fund split' ? '⇄' : entry.type === 'Extra' ? '✦' : count ? '=' : adjust ? (out ? '−' : '+') : out ? '↗' : '↙'
    return `
    <li class="entry">
      <span class="entry-icon ${entry.type === 'Extra' ? 'bonus' : entry.type === 'Fund split' || count ? '' : out ? 'negative' : 'positive'}" aria-hidden="true">${mark}</span>
      <div class="entry-label"><strong>${esc(label)}</strong>
        <small>${esc(entry.note && entry.category ? entry.category + ' · ' : '')}${adjust && entry.note ? 'Balance adjustment · ' : ''}${entry.fromTravel ? TRAVEL_FUND + ' · ' : ''}${new Date(entry.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small>
        ${entry.split ? '<small>' + [entry.split.austria && 'Austria ' + fmt(entry.split.austria, entry.currency), entry.split.travel && TRAVEL_FUND + ' ' + fmt(entry.split.travel, entry.currency)].filter(Boolean).join(' · ') + '</small>' : ''}
      </div>
      <div class="entry-amount">${entryAmount(entry)}</div>
      ${readOnly ? '' : '<button class="correct quiet" data-act="correct" data-ref="' + entry.id + '" aria-label="Correct ' + esc(label) + '">···</button>'}
    </li>`
  }).join('')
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
    ${readOnly ? `<div class="closed-banner" role="status">${icons.lock} This month is closed.</div>` : ''}
    <div class="layout">
      <div class="main-column">
        <section class="allowance hero-stack" aria-labelledby="allowance-title">
          <div class="balance-heading"><h2 id="allowance-title">Available to spend</h2></div>
          <div class="cash-grid">
            ${['ALL', 'EUR'].map(currency => {
              const amount = currency === 'EUR' ? value.spendingEur : value.spendingAll
              return `<div class="cash-box ${currency === 'EUR' ? 'eur' : ''}"><strong>${fmt(amount, currency)}</strong>
                <div class="cash-actions">
                  <button data-act="adjust" data-currency="${currency}" ${readOnly ? 'disabled' : ''} aria-label="Add or remove ${currency}">+ / −</button>
                  <button data-act="move" data-currency="${currency}" ${amount <= 0 ? 'disabled' : ''}>Move ${currency}</button>
                </div></div>`
            }).join('')}
          </div>
          <p class="cash-estimate">Euros ≈ ${fmt(exchange.spendingEurAll)} · Iliria 98 · ${ILIRIA.date}</p>
          <div class="meter" aria-hidden="true"><span style="width:${percent}%"></span></div>
          <div class="meter-info"><span>${fmt(value.spent)} spent this month</span>
            <span>${fmt(Math.abs(value.available))} ${value.available < 0 ? 'used from earlier balances' : 'left from this month'}</span></div>
        </section>
        <div class="actions-block" aria-label="Log a transaction">
          <div class="actions-primary">
            <button class="primary" data-act="expense" ${readOnly ? 'disabled' : ''}>${icons.plus} Add expense</button>
            <button class="accent-btn" data-act="scan" ${readOnly ? 'disabled' : ''}>${icons.scan} Scan receipt</button>
          </div>
          <div class="actions-secondary">
            <button data-act="income" ${readOnly ? 'disabled' : ''}>${icons.income} Add income</button>
            <button data-act="bonus" ${readOnly ? 'disabled' : ''}>${icons.bonus} Bonus / winnings</button>
          </div>
        </div>
        <section class="paper fund-overview" aria-labelledby="fund-overview-title">
          <div class="panel-head"><h2 id="fund-overview-title">Funds</h2></div>
          <div class="fund-grid">
            <a href="#austria-title"><strong>Austria</strong><span>${fmt(exchange.savedEur, 'EUR')} <small>estimated</small></span></a>
            <div><strong>${TRAVEL_FUND}</strong><span>${fmt(value.travel.ALL)} · ${fmt(value.travel.EUR, 'EUR')}</span></div>
          </div>
        </section>
        <section class="paper activity" aria-labelledby="activity-title">
          <div class="panel-head"><h2 id="activity-title">Expenses &amp; income</h2><span>${value.entries.length} ${value.entries.length === 1 ? 'entry' : 'entries'}</span></div>
          ${entryRows ? '<ul>' + entryRows + '</ul>' : '<div class="empty">No entries this month.</div>'}
        </section>
      </div>
      <aside>
        <section class="paper category-card" aria-labelledby="category-title">
          <div class="panel-head"><h2 id="category-title">Spending by category</h2><span>${fmt(value.spent)}</span></div>
          ${categoryRows ? '<div class="category-list">' + categoryRows + '</div>' : '<p class="form-tip">No expenses logged this month.</p>'}
        </section>
        <section class="paper austria" aria-labelledby="austria-title">
          <div class="panel-head"><h2 id="austria-title">Austria savings</h2><span class="lock-icon">${icons.lock}</span></div>
          <div class="balances"><strong>${fmt(value.lockedAll)}</strong><strong>${fmt(value.lockedEur, 'EUR')}</strong></div>
          ${opening ? '' : '<p class="form-tip">Starting balance awaits setup.</p>'}
          <div class="goal-progress">
            <div><strong>${fmt(exchange.savedEur, 'EUR')}</strong><span>of ${fmt(AUSTRIA_GOAL_EUR, 'EUR')}</span></div>
            <progress aria-label="Austria savings goal" max="${AUSTRIA_GOAL_EUR}" value="${Math.min(exchange.savedEur, AUSTRIA_GOAL_EUR)}"></progress>
            <small>${exchange.remainingEur ? fmt(exchange.remainingEur, 'EUR') + ' to go' : 'Goal reached'}</small>
          </div>
          <div class="stat"><span>Contributed this month</span><strong>${fmt(value.locked)}</strong></div>
          <div class="stat"><span>Monthly goal</span><strong>${value.target ? fmt(value.target) : 'None set'}</strong></div>
          ${readOnly ? '' : '<div class="savings-actions"><button data-act="goal">Edit goal</button></div>'}
          ${savingsRows ? '<details class="savings-history"><summary>Contributions</summary>' + savingsRows + '</details>' : ''}
          <p class="rate-note"><a href="${ILIRIA.url}" target="_blank" rel="noopener noreferrer">Iliria 98</a> · ${ILIRIA.date} · ${fmt(ILIRIA.sell)} per EUR</p>
        </section>
        <section class="paper month-summary" aria-labelledby="month-title">
          <div class="panel-head"><h2 id="month-title">Month summary</h2></div>
          <div class="stat"><span>Income logged</span><strong>${fmt(value.income)}</strong></div>
          <div class="stat"><span>Bonuses &amp; winnings</span><strong>${fmt(value.bonuses)}</strong></div>
          ${value.adjusted ? '<div class="stat"><span>Balance adjustments</span><strong class="' + (value.adjusted > 0 ? 'amount-in' : 'amount-out') + '">' + (value.adjusted > 0 ? '+' : '−') + fmt(Math.abs(value.adjusted)) + '</strong></div>' : ''}
          <div class="stat"><span>Expenses logged</span><strong>${fmt(value.spent)}</strong></div>
          <div class="stat"><span>Moved to Austria</span><strong>${fmt(value.locked)}</strong></div>
          <div class="stat"><span>Moved to ${TRAVEL_FUND}</span><strong>${fmt(value.travelMoved)}</strong></div>
          <div class="month-status">${closeStatus}</div>
        </section>
      </aside>
    </div>`
}

function openForm(action, id, moveCurrency) {
  const value = summarize(rows, month, opening ?? undefined)
  const move = action === 'move'
  const count = action === 'count'
  const adjust = action === 'adjust'
  if (value.closed && !move && !count) return
  const expense = action === 'expense' || action === 'scan'
  const income = action === 'income'
  const bonus = action === 'bonus'
  const entryType = expense ? 'Expense' : income ? 'Income' : bonus ? 'Extra' : null
  const close = action === 'close'
  const goal = action === 'goal'
  const correction = [...value.entries, ...value.contributions].find(entry => entry.id === id)
  const title = action === 'scan' ? 'Scan receipt' : expense ? 'Add expense' : income ? 'Add income' : bonus ? 'Add bonus or winnings' : close ? 'Close ' + monthTitle(month)
    : goal ? 'Monthly Austria goal' : move ? 'Move ' + moveCurrency : adjust ? 'Add or remove ' + moveCurrency : count ? 'Edit available balance' : 'Reverse entry'
  const defaultDate = month < today().slice(0, 7) ? monthEnd(month) : today()
  const lastAvailable = Math.max(0, Math.min(value.unspent, value.spendingAll))
  const moveAvailable = moveCurrency === 'EUR' ? value.spendingEur : value.spendingAll
  const dateInput = `<label>Date<input name="date" type="date" min="${OPENING_MONTH}-01" max="${today()}" value="${defaultDate}" required></label>`
  const scanFields = expense ? `
    <div class="scan-tools">
      <button type="button" id="pick-receipt">${icons.scan} Choose receipt photo</button>
      <input type="file" id="receipt-file" accept="image/*" hidden>
      <p id="scan-status" role="status"></p>
      <p id="scan-review" class="scan-review-banner" hidden></p>
      <details id="receipt-text" hidden><summary>Read receipt text</summary><pre></pre></details>
    </div>` : ''
  const categoryFields = expense ? `<fieldset class="category-fieldset">
    <legend>Category</legend>
    <div class="category-grid">${CATEGORIES.map(category => `<label class="chip-option">
      <input type="radio" name="category" value="${esc(category)}" ${category === 'Other' ? 'checked' : ''}>
      <span>${esc(category)}</span>
    </label>`).join('')}</div>
  </fieldset>` : `<label>Source<select name="category">${options(bonus ? EXTRA_SOURCES : INCOME_SOURCES)}</select></label>`
  const transaction = `
    ${income ? '<div class="presets">' + Object.entries(PAYCHECKS).map(([name, amount]) =>
      '<button type="button" data-pay="' + esc(name) + '">' + esc(name) + ' · ' + fmt(amount) + '</button>').join('') + '</div>' : ''}
    <div class="amount-input-row">
      <label>Amount<input name="n" type="number" inputmode="decimal" min="0.01" max="1000000000" step="0.01" placeholder="0.00" required ${action === 'expense' ? 'autofocus' : ''}></label>
      <label>Currency<select name="currency"><option>ALL</option><option>EUR</option></select></label>
    </div>
    <label id="equivalent" hidden>Equivalent in ALL<input name="all" type="number" inputmode="decimal" min="0.01" max="1000000000" step="0.01" disabled></label>
    ${categoryFields}
    ${expense ? '<label>Pay from<select name="funding"></select></label>' : ''}
    ${dateInput}`
  const closeFields = `
    <div class="stat"><span>Income</span><strong>${fmt(value.income)}</strong></div>
    <div class="stat"><span>Bonuses &amp; winnings</span><strong>${fmt(value.bonuses)}</strong></div>
    <div class="stat"><span>Expenses</span><strong>${fmt(value.spent)}</strong></div>
    <div class="stat"><span>Austria this month</span><strong>${fmt(value.locked)}</strong></div>
    <div class="stat"><span>${value.available < 0 ? 'Overspent' : 'Left to decide'}</span><strong>${fmt(Math.abs(value.available))}</strong></div>
    ${value.locked < value.target ? '<p class="form-tip">Austria contribution is ' + fmt(value.target - value.locked) + ' below the monthly goal.</p>' : ''}
    ${lastAvailable ? '<label>Extra sent to Austria (optional)<input name="extra" type="number" min="0" max="' + lastAvailable + '" step="0.01" inputmode="decimal" placeholder="0 ALL"></label>' : ''}
    <p class="form-tip">Closing freezes your entries for this month.</p>`
  const savingsFields = goal ? `
    <label>Amount in ALL<input name="n" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" value="${value.target}" required autofocus></label>
    <p class="form-tip">Applies from ${monthTitle(month)} onward. Use Move ALL or Move EUR to add to Austria.</p>` : `
    <p class="form-tip">${fmt(moveAvailable, moveCurrency)} available</p>
    <label>Amount in ${moveCurrency}<input name="n" type="number" min="0.01" max="${moveAvailable}" step="0.01" inputmode="decimal" required autofocus></label>
    <label>To<select name="fund"><option value="austria">Austria</option><option value="travel">${TRAVEL_FUND}</option></select></label>`

  const saveLabel = close ? 'Close month' : correction ? 'Confirm reversal' : expense ? 'Save expense'
    : goal ? 'Save goal' : move ? 'Move money' : adjust ? 'Save adjustment' : count ? 'Save balance' : bonus ? 'Save bonus or winnings' : 'Save income'
  const countFields = `<p class="form-tip">Enter your spendable cash and bank totals after any moves to your funds.</p>
    <div class="form-row equal">
      <label>Available ALL<input name="spendingAll" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" value="${value.spendingAll}" required autofocus></label>
      <label>Available EUR<input name="spendingEur" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" value="${value.spendingEur}" required></label>
    </div>`
  const adjustFields = `
    <p class="form-tip">${fmt(moveAvailable, moveCurrency)} available now · <span id="adjust-preview"></span></p>
    <fieldset class="direction-fieldset"><legend>Change</legend>
      <div class="direction-grid">
        <label class="chip-option add"><input type="radio" name="direction" value="add" checked><span>+ Add</span></label>
        <label class="chip-option remove"><input type="radio" name="direction" value="remove"><span>− Remove</span></label>
      </div>
    </fieldset>
    <label>Amount in ${moveCurrency}<input name="n" type="number" min="0.01" max="1000000000" step="0.01" inputmode="decimal" placeholder="0.00" required autofocus></label>
    ${dateInput}
    <p class="form-tip">Only this amount changes. It is listed under Expenses &amp; income.</p>`
  modal.innerHTML = `<form>
    <div class="modal-head"><h2 id="form-title">${title}</h2><button type="button" id="cancel" class="quiet" aria-label="Cancel">×</button></div>
    <div class="modal-body">
      ${entryType ? (action === 'scan' ? scanFields + transaction : transaction + scanFields) : close ? closeFields
        : goal || move ? savingsFields : adjust ? adjustFields : count ? countFields : correction?.type === 'Balance count'
          ? '<p>Undo this balance update?</p>'
          : '<p>Reverse ' + esc(correction?.note || correction?.category || (correction?.type === 'Fund split' ? 'fund transfer' : correction?.type)) + ' · ' + fmt(correction?.n ?? 0, correction?.currency) + '?</p>'}
      ${goal || move || count ? '' : `<label>${close ? 'Note (optional)' : correction ? 'Reason (optional)' : 'Description (optional)'}
        <input name="note" maxlength="160" placeholder="${expense ? 'e.g. Groceries' : adjust ? 'e.g. Cash found, ATM fee' : ''}">
      </label>`}
    </div>
    <div class="modal-foot">
      <p id="form-error" role="alert"></p>
      <button class="primary save" type="submit">${saveLabel}</button>
    </div>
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
    if (expense) {
      const currency = fields.currency.value
      const selected = fields.funding.value
      fields.funding.innerHTML = foreign ? '<option value="eur">Spendable euros</option><option value="all">Spendable lek (converted)</option>' : '<option value="all">Spendable lek</option>'
      if (value.travel[currency] > 0) fields.funding.add(new Option(TRAVEL_FUND + ' · ' + fmt(value.travel[currency], currency), 'travel'))
      if (selected === 'travel' && value.travel[currency] > 0) fields.funding.value = selected
    }
    suggestEquivalent()
  }
  function suggestEquivalent() {
    if (!fields.all.disabled && fields.n.value && !fields.all.dataset.edited) {
      fields.all.value = round(Number(fields.n.value) * ILIRIA.buy)
    }
  }
  if (entryType) {
    fields.currency.onchange = selectCurrency
    fields.n.oninput = suggestEquivalent
    fields.all.oninput = () => { fields.all.dataset.edited = fields.all.value ? 'true' : '' }
    selectCurrency()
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
  if (adjust) {
    const preview = form.querySelector('#adjust-preview')
    const update = () => {
      const sign = fields.direction.value === 'remove' ? -1 : 1
      preview.textContent = 'after: ' + fmt(round(moveAvailable + sign * (Number(fields.n.value) || 0)), moveCurrency)
    }
    fields.n.oninput = update
    for (const radio of fields.direction) radio.onchange = update
    update()
  }
  if (expense) {
    const picker = form.querySelector('#receipt-file')
    const trigger = form.querySelector('#pick-receipt')
    const status = form.querySelector('#scan-status')
    const review = form.querySelector('#scan-review')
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
      review.hidden = true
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
          fields.all.dataset.edited = ''
          selectCurrency()
        }
        if (found.date >= OPENING_MONTH + '-01' && found.date <= today()) fields.date.value = found.date
        status.textContent = ''
        review.hidden = false
        review.textContent = found.n === null ? 'Check the receipt text and enter the total.' : 'Receipt scanned. Check the amount and date before saving.'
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
    const amount = Number(fields.n?.value)
    const currency = fields.currency?.value
    const entry = close ? { type: 'Month close', date: monthEnd(month), extra: Number(fields.extra?.value || 0), note }
      : correction ? { type: 'Reverse', date: correction.date, ref: id, note }
      : goal ? { type: 'Austria goal', date: defaultDate, n: Number(fields.n.value), note }
      : count ? { type: 'Balance count', date: today(), spendingAll: Number(fields.spendingAll.value), spendingEur: Number(fields.spendingEur.value), note }
      : adjust ? { type: 'Adjustment', date: fields.date.value, currency: moveCurrency, direction: fields.direction.value, n: amount, all: moveCurrency === 'EUR' ? round(amount * ILIRIA.buy) : amount, note }
      : move ? { type: 'Fund split', date: today(), currency: moveCurrency, split: { [fields.fund.value]: amount }, all: round(amount * ILIRIA.buy), note }
      : { type: entryType, date: fields.date.value, category: fields.category.value,
          n: amount, currency, all: Number(fields.all.value),
          fromSpendingEur: fields.funding?.value === 'eur', fromTravel: fields.funding?.value === 'travel', note }
    saving = button.disabled = true
    button.textContent = 'Saving…'
    form.querySelector('#form-error').textContent = ''
    try {
      await request(entry)
      month = entry.date.slice(0, 7)
      modal.close()
      render()
      showToast(close ? 'Month closed.' : correction ? 'Entry reversed.' : move ? 'Money moved.' : adjust ? 'Balance adjusted.' : count ? 'Balance updated.' : goal ? 'Goal saved.' : 'Entry saved.')
    } catch (error) {
      form.querySelector('#form-error').textContent = error.message
      button.textContent = saveLabel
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
  else openForm(button.dataset.act, Number(button.dataset.ref), button.dataset.currency)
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
    app.innerHTML = '<div class="error-banner" role="alert"><p>Could not load your ledger. Check your connection and try again.</p><button class="primary" data-act="retry">Retry</button></div>'
  }
}
load()
