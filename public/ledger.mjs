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
  const goals = {}
  const blank = () => ({ income: 0, spent: 0, allowanceSpent: 0, entries: [], contributions: [], contributed: 0, extra: 0, closed: false, closeNote: '' })
  let rate = 90.1

  rows.forEach((row, index) => {
    if (reversed.has(index + 1)) return
    if (row.type === 'Opening') rate = row.rate
    const key = row.date.slice(0, 7)
    const item = months[key] ??= blank()
    if (row.type === 'Austria goal') goals[key] = row.n
    if (row.type === 'Austria contribution' || (row.type === 'Auto lock' && key >= SAVINGS_START)) {
      item.contributed = round(item.contributed + row.n)
      if (row.type === 'Austria contribution') item.contributions.push({ ...row, id: index + 1, currency: 'ALL' })
    }
    if (row.type === 'Month close' || row.type === 'Close') {
      item.closed = true
      item.closeNote = row.note
      if (row.type === 'Month close') {
        item.extra = row.extra
        item.closedGoal = row.goal
      }
    }
    const income = row.type === 'Income' || row.type === 'Extra'
    const expense = row.type === 'Expense'
    if (!income && !expense) return
    const currency = row.currency ?? (row.account?.endsWith('EUR') ? 'EUR' : 'ALL')
    const all = row.all ?? round(row.n * (currency === 'EUR' ? rate : 1))
    if (income) item.income = round(item.income + all)
    if (expense) {
      item.spent = round(item.spent + all)
      if (row.source !== 'Austria') item.allowanceSpent = round(item.allowanceSpent + all)
    }
    item.entries.push({ ...row, type: income ? 'Income' : 'Expense', id: index + 1, currency, all })
  })

  let lockedAll = opening.all
  for (const item of Object.values(months)) {
    lockedAll = round(lockedAll + item.contributed + item.extra)
  }
  const item = months[month] ?? blank()
  const goalMonth = Object.keys(goals).sort().findLast(key => key <= month)
  const target = item.closedGoal ?? goals[goalMonth] ?? lockFor(month)
  const locked = round(item.contributed + item.extra)
  const reserved = item.closed ? 0 : Math.max(0, Math.min(item.income, target) - locked)
  const planned = Math.max(0, EXPECTED_INCOME - Math.max(target, locked))
  const unspent = round(item.income - locked - item.allowanceSpent)
  return {
    ...item, target, locked, reserved, planned, unspent, lockedAll, lockedEur: opening.eur,
    available: round(unspent - reserved),
    plannedLeft: round(planned - item.allowanceSpent),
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
    assert(validAmount(entry.extra, 0) && entry.extra <= Math.max(0, summary.unspent), 'Use up to the amount left this month for extra Austria savings.')
    return { date, type, note, extra: entry.extra, goal: summary.target }
  }
  if (type === 'Reverse') {
    assert(Number.isInteger(entry.ref) && [...summary.entries, ...summary.contributions].some(row => row.id === entry.ref), 'Choose an active entry from this month.')
    return { date, type, note, ref: entry.ref }
  }
  if (type === 'Austria goal' || type === 'Austria contribution') {
    assert(validAmount(entry.n, type === 'Austria goal' ? 0 : 0.01), 'Enter a valid amount in ALL.')
    return { date, type, note, n: entry.n }
  }
  assert(type === 'Expense' || type === 'Income', 'Choose income or expense.')
  assert((type === 'Expense' ? CATEGORIES : INCOME_SOURCES).includes(entry.category), 'Choose a category.')
  assert(['ALL', 'EUR'].includes(entry.currency) && validAmount(entry.n), 'Enter a valid amount with up to two decimal places.')
  const all = entry.currency === 'ALL' ? entry.n : entry.all
  assert(validAmount(all), 'Enter the expense or income equivalent in ALL.')
  return { date, type, note, n: entry.n, all, currency: entry.currency, category: entry.category }
}
