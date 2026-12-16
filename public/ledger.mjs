export const OPENING_MONTH = '2026-12'
export const SAVINGS_START = '2027-01'
export const DEFAULT_AUSTRIA_GOAL = 50_000
export const PAYCHECKS = { 'Eda Dental': 50_000, FREDI: 40_000 }
export const EXPECTED_INCOME = Object.values(PAYCHECKS).reduce((sum, pay) => sum + pay, 0)
export const AUSTRIA_GOAL_EUR = 20_000
export const TRAVEL_FUND = 'Travel/Fun'
export const CATEGORIES = ['Food', 'Fuel', 'Motorcycle', 'Phone', 'Travel', 'Shopping', 'Health', 'Education', 'Other']
export const INCOME_SOURCES = [...Object.keys(PAYCHECKS), 'Other income']
export const EXTRA_SOURCES = ['Bonus', 'Winnings', 'Pocket money', 'Gift', 'Side project', 'Sale', 'Other extra']
const sources = { Expense: CATEGORIES, Income: INCOME_SOURCES, Extra: EXTRA_SOURCES }

export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tirane' }).format(new Date())
export const round = value => Math.round(value * 100) / 100
const defaultGoal = month => month >= SAVINGS_START ? DEFAULT_AUSTRIA_GOAL : 0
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
  const blank = () => ({ income: 0, bonuses: 0, adjusted: 0, spent: 0, allowanceSpent: 0, entries: [], contributions: [], contributed: 0, travelMoved: 0, extra: 0, closed: false, closeNote: '' })
  let rate = 90.1
  let lockedAll = opening.all
  let lockedEur = opening.eur
  const spending = { ALL: opening.spendingAll ?? 0, EUR: opening.spendingEur ?? 0 }
  const travel = { ALL: 0, EUR: 0 }

  rows.forEach((row, index) => {
    if (reversed.has(index + 1)) return
    const afterOpening = index + 1 > (opening.balanceAfter ?? 0)
    if (row.type === 'Opening') rate = row.rate
    const key = row.date.slice(0, 7)
    const item = months[key] ??= blank()
    if (row.type === 'Balance count') {
      const change = { ALL: 0, EUR: 0 }
      if (afterOpening) {
        change.ALL = round(row.spendingAll - spending.ALL)
        change.EUR = round(row.spendingEur - spending.EUR)
        spending.ALL = row.spendingAll
        spending.EUR = row.spendingEur
      }
      item.entries.push({ ...row, id: index + 1, change })
      return
    }
    if (row.type === 'Adjustment') {
      const sign = row.direction === 'remove' ? -1 : 1
      item.adjusted = round(item.adjusted + sign * row.all)
      if (afterOpening) spending[row.currency] = round(spending[row.currency] + sign * row.n)
      item.entries.push({ ...row, id: index + 1 })
      return
    }
    if (row.type === 'Austria goal') goals[key] = row.n
    if (row.type === 'Austria contribution' || (row.type === 'Auto lock' && key >= SAVINGS_START)) {
      item.contributed = round(item.contributed + row.n)
      if (afterOpening) {
        lockedAll = round(lockedAll + row.n)
        spending.ALL = round(spending.ALL - row.n)
      }
      if (row.type === 'Austria contribution') item.contributions.push({ ...row, id: index + 1, currency: 'ALL' })
    }
    if (row.type === 'Month close' || row.type === 'Close') {
      item.closed = true
      item.closeNote = row.note
      if (row.type === 'Month close') {
        item.extra = row.extra
        item.closedGoal = row.goal
        if (afterOpening) {
          lockedAll = round(lockedAll + row.extra)
          spending.ALL = round(spending.ALL - row.extra)
        }
      }
    }
    const splitOnly = row.type === 'Fund split'
    if (!splitOnly && !Object.hasOwn(sources, row.type)) return
    const currency = row.currency ?? (row.account?.endsWith('EUR') ? 'EUR' : 'ALL')
    const all = row.all ?? round(row.n * (currency === 'EUR' ? rate : 1))
    if (row.type === 'Income') item.income = round(item.income + all)
    if (row.type === 'Extra') item.bonuses = round(item.bonuses + all)
    if (row.type === 'Expense') {
      item.spent = round(item.spent + all)
      if (row.source !== 'Austria' && !row.fromTravel) item.allowanceSpent = round(item.allowanceSpent + all)
      if (afterOpening && row.source !== 'Austria') {
        if (row.fromTravel) travel[currency] = round(travel[currency] - row.n)
        else if (row.fromSpendingEur) spending.EUR = round(spending.EUR - row.n)
        else spending.ALL = round(spending.ALL - all)
      }
    } else if (afterOpening && !splitOnly) {
      spending[currency] = round(spending[currency] + row.n)
    }
    if (row.split) {
      const { austria, travel: travelShare } = row.split
      item.contributed = round(item.contributed + austria * all / row.n)
      item.travelMoved = round(item.travelMoved + travelShare * all / row.n)
      if (afterOpening) {
        spending[currency] = round(spending[currency] - austria - travelShare)
        travel[currency] = round(travel[currency] + travelShare)
        if (currency === 'EUR') lockedEur = round(lockedEur + austria)
        else lockedAll = round(lockedAll + austria)
      }
    }
    item.entries.push({ ...row, id: index + 1, currency, all })
  })

  const item = months[month] ?? blank()
  const goalMonth = Object.keys(goals).sort().findLast(key => key <= month)
  const target = item.closedGoal ?? goals[goalMonth] ?? defaultGoal(month)
  const locked = round(item.contributed + item.extra)
  const planned = Math.max(0, EXPECTED_INCOME - locked - item.travelMoved)
  const unspent = round(item.income + item.bonuses + item.adjusted - locked - item.travelMoved - item.allowanceSpent)
  return {
    ...item, target, locked, planned, unspent, lockedAll, lockedEur, spendingAll: spending.ALL, spendingEur: spending.EUR, travel,
    available: unspent,
    plannedLeft: round(planned - item.allowanceSpent),
    entries: item.entries.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  }
}

export function spendingByCategory(entries) {
  const totals = new Map()
  for (const row of entries) {
    if (row.type !== 'Expense') continue
    const category = row.category || 'Other'
    totals.set(category, round((totals.get(category) ?? 0) + row.all))
  }
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function validAmount(value, minimum = 0.01) {
  return Number.isFinite(value) && value >= minimum && value <= 1e9 && round(value) === value
}

function validateSplit(split, maximum) {
  const austria = split?.austria ?? 0
  const travel = split?.travel ?? 0
  assert(validAmount(austria, 0) && validAmount(travel, 0), `Enter valid amounts for Austria and ${TRAVEL_FUND}.`)
  const total = round(austria + travel)
  assert(total === 0 || total <= maximum, 'The split is larger than the available amount.')
  return total ? { austria, travel } : undefined
}

export function validate(rows, entry, now = today(), opening = undefined) {
  assert(entry && typeof entry === 'object', 'Enter an entry.')
  const { date, type, note } = entry
  assert(validDate(date) && date >= OPENING_MONTH + '-01' && date <= now, 'Choose a date from December 2026 through today.')
  assert(typeof note === 'string' && note.length <= 160, 'Keep the note to 160 characters.')
  const month = date.slice(0, 7)
  const summary = summarize(rows, month, opening)
  assert(!summary.closed, 'This month is closed.')
  if (type === 'Balance count') {
    const { spendingAll, spendingEur } = entry
    assert(date === now, 'Use today for your current balance.')
    assert(validAmount(spendingAll, 0) && validAmount(spendingEur, 0), 'Enter valid ALL and EUR balances.')
    return { date, type, note, spendingAll, spendingEur }
  }
  if (type === 'Adjustment') {
    const { currency, direction, n } = entry
    assert(currency === 'ALL' || currency === 'EUR', 'Choose ALL or EUR.')
    assert(direction === 'add' || direction === 'remove', 'Choose add or remove.')
    assert(validAmount(n), 'Enter a valid amount with up to two decimal places.')
    const all = currency === 'ALL' ? n : entry.all
    assert(validAmount(all), 'Enter the equivalent amount in ALL.')
    if (direction === 'remove') assert(n <= (currency === 'EUR' ? summary.spendingEur : summary.spendingAll), `This is more than your available ${currency}.`)
    return { date, type, note, currency, direction, n, all }
  }
  if (type === 'Month close') {
    assert(month < now.slice(0, 7) && date === monthEnd(month), 'Close the month after it ends.')
    assert(validAmount(entry.extra, 0) && entry.extra <= Math.max(0, Math.min(summary.unspent, summary.spendingAll)), 'Use up to the amount left in spendable lek for extra Austria savings.')
    return { date, type, note, extra: entry.extra, goal: summary.target }
  }
  if (type === 'Reverse') {
    assert(Number.isInteger(entry.ref) && [...summary.entries, ...summary.contributions].some(row => row.id === entry.ref), 'Choose an active entry from this month.')
    const saved = { date, type, note, ref: entry.ref }
    const next = summarize([...rows, saved], month, opening)
    assert(next.travel.ALL >= 0 && next.travel.EUR >= 0, `Correct any expenses paid from this ${TRAVEL_FUND} balance first.`)
    assert(next.spendingEur >= Math.min(0, summary.spendingEur), 'Correct entries that used these euros first.')
    return saved
  }
  if (type === 'Austria goal' || type === 'Austria contribution') {
    assert(validAmount(entry.n, type === 'Austria goal' ? 0 : 0.01), 'Enter a valid amount in ALL.')
    if (type === 'Austria contribution') assert(entry.n <= summary.spendingAll, 'This is more than your available lek.')
    return { date, type, note, n: entry.n }
  }
  assert(typeof type === 'string' && (type === 'Fund split' || Object.hasOwn(sources, type)), 'Choose an entry type.')
  const { currency } = entry
  assert(currency === 'ALL' || currency === 'EUR', 'Choose ALL or EUR.')
  if (type === 'Fund split') {
    const split = validateSplit(entry.split, currency === 'EUR' ? summary.spendingEur : summary.spendingAll)
    assert(split, `Enter an amount for Austria or ${TRAVEL_FUND}.`)
    const n = round(split.austria + split.travel)
    const all = currency === 'ALL' ? n : entry.all
    assert(validAmount(all), 'Enter the equivalent amount in ALL.')
    return { date, type, note, currency, split, n, all }
  }
  assert(sources[type].includes(entry.category), 'Choose a category.')
  assert(validAmount(entry.n), 'Enter a valid amount with up to two decimal places.')
  const all = currency === 'ALL' ? entry.n : entry.all
  assert(validAmount(all), 'Enter the equivalent amount in ALL.')
  const saved = { date, type, note, n: entry.n, all, currency, category: entry.category }
  if (type === 'Income' || type === 'Extra') {
    const split = validateSplit(entry.split, Math.min(entry.n, entry.n + (currency === 'EUR' ? summary.spendingEur : summary.spendingAll)))
    if (split) saved.split = split
  }
  if (entry.fromTravel === true) {
    assert(type === 'Expense' && entry.n <= summary.travel[currency], `This is more than your ${TRAVEL_FUND} balance in this currency.`)
    assert(entry.fromSpendingEur !== true, `Choose ${TRAVEL_FUND} or spending for this expense.`)
    saved.fromTravel = true
  }
  if (entry.fromSpendingEur === true) {
    assert(type === 'Expense' && entry.currency === 'EUR', 'Only EUR expenses can use your spendable euros.')
    assert(entry.n <= summary.spendingEur, 'This is more than you have in spendable euros.')
    saved.fromSpendingEur = true
  }
  return saved
}
