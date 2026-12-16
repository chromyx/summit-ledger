export const OPENING_MONTH = '2026-12'
export const SAVINGS_START = '2027-01'
export const MONTHLY_LOCK = 50_000
export const PAYCHECKS = { 'Eda Dental': 50_000, FREDI: 40_000 }
export const EXPECTED_INCOME = Object.values(PAYCHECKS).reduce((sum, pay) => sum + pay, 0)
export const CATEGORIES = ['Food', 'Fuel', 'Motorcycle', 'Phone', 'Travel', 'Shopping', 'Health', 'Education', 'Other']
export const INCOME_SOURCES = [...Object.keys(PAYCHECKS), 'Other income']

export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tirane' }).format(new Date())
export const round = value => Math.round(value * 100) / 100
export const lockFor = month => month >= SAVINGS_START ? MONTHLY_LOCK : 0
export const monthEnd = month => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10)

export function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date)) return false
  const value = new Date(date)
  return Number.isFinite(+value) && value.toISOString().slice(0, 10) === date
}

export function summarize(rows, month, opening = { all: 0, eur: 0 }) {
  const reversed = new Set(rows.filter(row => row.type === 'Reverse').map(row => row.ref))
  const months = {}
  const blank = () => ({ income: 0, spent: 0, entries: [], extra: 0, closed: false, closeNote: '' })
  let rate = 90.1

  rows.forEach((row, index) => {
    if (reversed.has(index + 1)) return
    if (row.type === 'Opening') rate = row.rate
    const key = row.date.slice(0, 7)
    const item = months[key] ??= blank()
    if (row.type === 'Month close' || row.type === 'Close') {
      item.closed = true
      item.closeNote = row.note
      if (row.type === 'Month close') item.extra = row.extra
    }
    const income = row.type === 'Income' || row.type === 'Extra'
    const expense = row.type === 'Expense' && row.source !== 'Austria'
    if (!income && !expense) return
    const currency = row.currency ?? (row.account?.endsWith('EUR') ? 'EUR' : 'ALL')
    const all = row.all ?? round(row.n * (currency === 'EUR' ? rate : 1))
    if (income) item.income = round(item.income + all)
    if (expense) item.spent = round(item.spent + all)
    item.entries.push({ ...row, type: income ? 'Income' : 'Expense', id: index + 1, currency, all })
  })

  let lockedAll = opening.all
  for (const [key, item] of Object.entries(months)) {
    lockedAll = round(lockedAll + Math.min(item.income, lockFor(key)) + item.extra)
  }
  const item = months[month] ?? blank()
  const target = lockFor(month)
  const locked = Math.min(item.income, target)
  const planned = EXPECTED_INCOME - target
  return {
    ...item, target, locked, planned, lockedAll, lockedEur: opening.eur,
    available: round(item.income - locked - item.spent - item.extra),
    plannedLeft: round(planned - item.spent),
    entries: item.entries.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function validAmount(value, minimum = 0.01) {
  return Number.isFinite(value) && value >= minimum && value <= 1e9 && round(value) === value
}

export function validate(rows, entry, now = today()) {
  assert(entry && typeof entry === 'object', 'Enter an entry.')
  const { date, type, note } = entry
  assert(validDate(date) && date >= OPENING_MONTH + '-01' && date <= now, 'Choose a date from December 2026 through today.')
  assert(typeof note === 'string' && note.length <= 160, 'Keep the note to 160 characters.')
  const month = date.slice(0, 7)
  const summary = summarize(rows, month)
  assert(!summary.closed, 'This month is closed.')
  if (type === 'Month close') {
    assert(month < now.slice(0, 7) && date === monthEnd(month), 'Close the month after it ends.')
    assert(validAmount(entry.extra, 0) && entry.extra <= Math.max(0, summary.available), 'Use up to the amount left this month for extra Austria savings.')
    return { date, type, note, extra: entry.extra }
  }
  if (type === 'Reverse') {
    assert(Number.isInteger(entry.ref) && summary.entries.some(row => row.id === entry.ref), 'Choose an active entry from this month.')
    return { date, type, note, ref: entry.ref }
  }
  assert(type === 'Expense' || type === 'Income', 'Choose income or expense.')
  assert((type === 'Expense' ? CATEGORIES : INCOME_SOURCES).includes(entry.category), 'Choose a category.')
  assert(['ALL', 'EUR'].includes(entry.currency) && validAmount(entry.n), 'Enter a valid amount with up to two decimal places.')
  const all = entry.currency === 'ALL' ? entry.n : entry.all
  assert(validAmount(all), 'Enter the expense or income equivalent in ALL.')
  return { date, type, note, n: entry.n, all, currency: entry.currency, category: entry.category }
}
