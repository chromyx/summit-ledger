import { AUSTRIA_GOAL_EUR, round } from './ledger.mjs'

export const ILIRIA = {
  buy: 89,
  sell: 89.7,
  date: '16 Dec 2026',
  url: 'https://iliria98.com/en'
}

export function exchangeSummary({ lockedAll, lockedEur, spendingEur }) {
  const savedEur = round(lockedEur + lockedAll / ILIRIA.sell)
  return {
    savedEur,
    remainingEur: Math.max(0, round(AUSTRIA_GOAL_EUR - savedEur)),
    spendingEurAll: round(spendingEur * ILIRIA.buy)
  }
}
