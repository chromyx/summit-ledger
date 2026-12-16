import assert from 'node:assert/strict'
import { test } from 'node:test'
import { summarize, validate } from './public/ledger.mjs'
import { parseReceipt } from './public/receipt.mjs'

const opening = { all: 125_000, eur: 700 }
const summary = (rows, month) => summarize(rows, month, opening)

const payday = '2027-01-11'
const make = (type, n, category, date = payday) => ({ type, n, category, date, currency: 'ALL', note: '' })

test('allowance reserves the goal while only recorded contributions grow savings', () => {
  const rows = []
  const post = entry => rows.push(validate(rows, entry, payday))
  assert.equal(summary(rows, '2027-01').lockedAll, 125_000)
  assert.equal(summary(rows, '2027-01').lockedEur, 700)
  post(make('Expense', 3_000, 'Travel'))
  assert.equal(summary(rows, '2027-01').available, -3_000)
  post(make('Income', 40_000, 'FREDI'))
  assert.equal(summary(rows, '2027-01').reserved, 40_000)
  assert.equal(summary(rows, '2027-01').available, -3_000)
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
  assert.equal(summary(rows, '2027-01').available, 60_000)
  assert.equal(summary(rows, '2027-02').target, 30_000)
  assert.equal(summary(rows, '2026-12').target, 0)
  rows.push(validate(rows, make('Austria contribution', 10_000), payday))
  assert.equal(summary(rows, '2027-01').reserved, 20_000)
  rows.push(validate(rows, { date: payday, type: 'Reverse', ref: 3, note: '' }, payday))
  assert.equal(summary(rows, '2027-01').lockedAll, 125_000)
  const feb = '2027-02-01'
  rows.push(validate(rows, make('Austria goal', 0, undefined, feb), feb))
  assert.equal(summary(rows, '2027-03').target, 0)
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
