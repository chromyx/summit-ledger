import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spendingByCategory, summarize, validate } from './public/ledger.mjs'
import { parseReceipt } from './public/receipt.mjs'
import { exchangeSummary } from './public/exchange.mjs'

const opening = { all: 125_000, eur: 700 }
const summary = (rows, month) => summarize(rows, month, opening)

const payday = '2027-01-11'
const make = (type, n, category, date = payday) => ({ type, n, category, date, currency: 'ALL', note: '' })

test('the monthly goal guides savings and the allowance reflects actual contributions', () => {
  const rows = []
  const post = entry => rows.push(validate(rows, entry, payday))
  assert.equal(summary(rows, '2027-01').lockedAll, 125_000)
  assert.equal(summary(rows, '2027-01').lockedEur, 700)
  post(make('Expense', 3_000, 'Travel'))
  assert.equal(summary(rows, '2027-01').available, -3_000)
  post(make('Income', 40_000, 'FREDI'))
  assert.equal(summary(rows, '2027-01').target, 50_000)
  assert.equal(summary(rows, '2027-01').available, 37_000)
  post(make('Income', 50_000, 'Eda Dental'))
  post({ ...make('Expense', 10, 'Food'), currency: 'EUR', all: 955.12 })
  assert.equal(summary(rows, '2027-01').lockedAll, 125_000)
  post(make('Austria contribution', 50_000))
  const january = summary(rows, '2027-01')
  assert.equal(january.lockedAll, 175_000)
  assert.equal(january.available, 36_044.88)
  assert.equal(january.plannedLeft, 36_044.88)
  assert.equal(summary(rows, '2027-02').available, 0)
})

test('close requires a finished month and only saves the chosen amount', () => {
  const rows = [make('Income', 90_000, 'Other income'), make('Austria contribution', 50_000)]
  const now = '2027-02-01'
  const close = { date: '2027-01-31', type: 'Month close', extra: 5_000, note: 'Rest for travel' }
  assert.throws(() => validate(rows, close, '2027-01-31'), /after it ends/)
  assert.throws(() => validate(rows, { ...close, extra: 40_001 }, now), /amount left/)
  assert.equal(summary([...rows, validate(rows, { ...close, extra: 0 }, now)], '2027-01').lockedAll, 175_000)
  rows.push(validate(rows, close, now))
  const january = summary(rows, '2027-01')
  assert.equal(january.available, 35_000)
  assert.equal(january.lockedAll, 180_000)
  assert.equal(january.closeNote, 'Rest for travel')
  assert.throws(() => validate(rows, make('Expense', 1, 'Travel'), now), /closed/)
  assert.equal(summary(rows, '2027-02').available, 0)
})

test('goals carry forward and correcting an open contribution updates the savings balance', () => {
  const rows = [make('Income', 90_000, 'Other income')]
  rows.push(validate(rows, make('Austria goal', 30_000), payday))
  assert.equal(summary(rows, '2027-01').available, 90_000)
  assert.equal(summary(rows, '2027-02').target, 30_000)
  assert.equal(summary(rows, '2026-12').target, 0)
  rows.push(validate(rows, make('Austria contribution', 10_000), payday))
  assert.equal(summary(rows, '2027-01').available, 80_000)
  rows.push(validate(rows, { date: payday, type: 'Reverse', ref: 3, note: '' }, payday))
  assert.equal(summary(rows, '2027-01').lockedAll, 125_000)
  const feb = '2027-02-01'
  rows.push(validate(rows, make('Austria goal', 0, undefined, feb), feb))
  assert.equal(summary(rows, '2027-03').target, 0)
})

test('bonuses increase available spending without changing income or the Austria goal', () => {
  const rows = [
    make('Income', 40_000, 'FREDI'),
    { date: payday, type: 'Extra', account: 'Cash · ALL', category: 'Family', n: 500 }
  ]
  rows.push(validate(rows, { ...make('Extra', 10, 'Winnings'), currency: 'EUR', all: 890 }, payday))
  assert.throws(() => validate(rows, make('Income', 100, 'Winnings'), payday), /category/)
  const result = summary(rows, '2027-01')
  assert.equal(result.income, 40_000)
  assert.equal(result.bonuses, 1_390)
  assert.equal(result.target, 50_000)
  assert.equal(result.available, 41_390)
  assert.equal(result.entries[0].type, 'Extra')
})

test('a payday split funds both balances in one entry and only the rest becomes available', () => {
  const balances = { all: 50_000, eur: 120, spendingAll: 1_000, spendingEur: 15 }
  const receipt = make('Income', 50_000, 'Eda Dental')
  const rows = [validate([], { ...receipt, split: { austria: 30_000, travel: 10_000 } }, payday, balances)]
  const result = summarize(rows, '2027-01', balances)
  assert.equal(result.income, 50_000)
  assert.equal(result.available, 10_000)
  assert.equal(result.spendingAll, 11_000)
  assert.equal(result.lockedAll, 80_000)
  assert.equal(result.travel.ALL, 10_000)
  assert.throws(() => validate([], { ...receipt, split: { austria: 48_000, travel: 5_000 } }, payday, balances), /larger/)
})

test('a Travel expense uses the allocated currency without reducing available cash twice', () => {
  const balances = { all: 50_000, eur: 120, spendingAll: 1_000, spendingEur: 100 }
  const rows = [validate([], { ...make('Fund split', 0), currency: 'EUR', split: { austria: 10, travel: 50 }, all: 5_340 }, payday, balances)]
  const ticket = { ...make('Expense', 20, 'Travel'), currency: 'EUR', all: 1_780, fromTravel: true }
  rows.push(validate(rows, ticket, payday, balances))
  const result = summarize(rows, '2027-01', balances)
  assert.equal(result.spendingEur, 40)
  assert.equal(result.lockedEur, 130)
  assert.equal(result.spent, 1_780)
  assert.equal(result.allowanceSpent, 0)
  assert.equal(summarize(rows, '2027-02', balances).travel.EUR, 30)
  assert.throws(() => validate(rows, { ...ticket, n: 31 }, payday, balances), /more than your Travel\/Fun balance/)
  assert.throws(() => validate(rows, { type: 'Reverse', ref: 1, date: payday, note: '' }, payday, balances), /expenses paid from this Travel/)
})

test('spendable euros have their own balance and a dated rate separate from Austria', () => {
  const balances = { all: 89_700, eur: 1_000, spendingAll: 30_000, spendingEur: 700 }
  const expense = { ...make('Expense', 50, 'Food'), currency: 'EUR', all: 4_450, fromSpendingEur: true }
  const rows = [validate([], expense, payday, balances)]
  const result = summarize(rows, '2027-01', balances)
  assert.equal(result.spent, 4_450)
  assert.equal(result.available, -4_450)
  assert.equal(result.spendingAll, 30_000)
  assert.equal(result.spendingEur, 650)
  assert.deepEqual(exchangeSummary(result), { savedEur: 2_000, remainingEur: 18_000, spendingEurAll: 57_850 })
  assert.throws(() => validate(rows, { ...expense, n: 651 }, payday, balances), /more than you have/)
  rows.push(validate(rows, { type: 'Reverse', date: payday, note: '', ref: 1 }, payday, balances))
  assert.equal(summarize(rows, '2027-02', balances).spendingEur, 700)
})

test('a current cash snapshot keeps old spending in categories without deducting it twice', () => {
  const opening = { all: 50_000, eur: 100, spendingAll: 5_000, spendingEur: 200, balanceAfter: 2 }
  const rows = [make('Expense', 1_500, 'Food'), make('Austria contribution', 5_000)]
  rows.push(validate(rows, make('Expense', 500, 'Food'), payday, opening))
  rows.push(validate(rows, make('Expense', 300, 'Travel'), payday, opening))
  rows.push(validate(rows, make('Extra', 100, 'Winnings'), payday, opening))
  const result = summarize(rows, '2027-01', opening)
  assert.equal(result.spendingAll, 4_300)
  assert.equal(result.spendingEur, 200)
  assert.equal(result.lockedAll, 50_000)
  assert.deepEqual(spendingByCategory(result.entries), [['Food', 2_000], ['Travel', 300]])
})

test('past entries can be read without re-adding legacy bank and savings balances', () => {
  const rows = [
    { date: '2026-12-01', type: 'Opening', rate: 95, austria: 900_000 },
    { date: '2026-12-02', type: 'Income', n: 100, account: 'Cash · EUR' },
    { date: '2026-12-03', type: 'Transfer', n: 60_000 },
    { date: '2026-12-04', type: 'Allocate', austria: 10_000 },
    { date: '2026-12-05', type: 'Expense', n: 10, account: 'Cash · EUR', source: 'Travel' },
    { date: '2026-12-06', type: 'Expense', n: 100, source: 'Spending' },
    { date: '2026-12-06', type: 'Expense', n: 500, source: 'Austria' }
  ]
  rows.push(validate(rows, { date: '2026-12-06', type: 'Reverse', ref: 6, note: 'Duplicate' }, payday))
  const december = summary(rows, '2026-12')
  assert.equal(december.available, 8_550)
  assert.equal(december.lockedAll, 125_000)
  assert.equal(december.entries.length, 3)
  assert.equal(december.spent, 1_450)
})

test('receipt parsing prioritizes total due and leaves ambiguous totals empty', () => {
  assert.deepEqual(parseReceipt('16/12/2026\nNëntotal: 100,00\nTVSH 20,00\nTOTALI 120,00 LEKË'), { n: 120, currency: 'ALL', date: '2026-12-16' })
  assert.deepEqual(parseReceipt('Total: 50.12\nTotal due: €1.205,50'), { n: 1205.5, currency: 'EUR', date: null })
  assert.equal(parseReceipt('TOTAL 100.00\nTOTAL 150.00').n, null)
})

test('an end-of-day count updates spendable balances and preserves transactions and funds', () => {
  const opening = { all: 5_000, eur: 100, spendingAll: 0, spendingEur: 25 }
  const rows = []
  const add = entry => rows.push(validate(rows, entry, payday, opening))
  add(make('Extra', 1_000, 'Bonus'))
  add({ ...make('Fund split', 500), split: { austria: 500 } })
  add({ date: payday, type: 'Balance count', note: '', spendingAll: 450, spendingEur: 30 })
  add(make('Expense', 50, 'Food'))
  const result = summarize(rows, '2027-01', opening)
  assert.equal(result.spendingAll, 400)
  assert.equal(result.spendingEur, 30)
  assert.equal(result.lockedAll, 5_500)
  assert.equal(result.bonuses, 1_000)
  assert.equal(result.spent, 50)
  assert.equal(result.entries.length, 4)
})

test('adding or removing available money changes only that amount and is listed with a sign', () => {
  const opening = { all: 5_000, eur: 100, spendingAll: 10_000, spendingEur: 50 }
  const rows = []
  const add = entry => rows.push(validate(rows, entry, payday, opening))
  add(make('Expense', 1_000, 'Food'))
  add({ date: payday, type: 'Adjustment', note: 'Cash found', currency: 'ALL', direction: 'add', n: 2_500 })
  add({ date: payday, type: 'Adjustment', note: '', currency: 'EUR', direction: 'remove', n: 20, all: 1_780 })
  assert.throws(() => validate(rows, { date: payday, type: 'Adjustment', note: '', currency: 'EUR', direction: 'remove', n: 31, all: 2_759 }, payday, opening), /more than your available EUR/)
  let result = summarize(rows, '2027-01', opening)
  assert.equal(result.spendingAll, 11_500)
  assert.equal(result.spendingEur, 30)
  assert.equal(result.adjusted, 720)
  assert.equal(result.available, -280)
  assert.equal(result.spent, 1_000)
  assert.deepEqual(spendingByCategory(result.entries), [['Food', 1_000]])
  assert.deepEqual(result.entries.map(row => row.type), ['Adjustment', 'Adjustment', 'Expense'])
  add({ date: payday, type: 'Reverse', note: '', ref: 2 })
  result = summarize(rows, '2027-01', opening)
  assert.equal(result.spendingAll, 9_000)
  add({ date: payday, type: 'Balance count', note: '', spendingAll: 9_500, spendingEur: 30 })
  assert.deepEqual(summarize(rows, '2027-01', opening).entries[0].change, { ALL: 500, EUR: 0 })
})
