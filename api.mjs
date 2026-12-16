import { validate } from './public/ledger.mjs'

export function parseOpening(raw) {
  if (!raw) return null
  let opening
  try {
    opening = JSON.parse(raw)
  } catch {
    return null
  }
  const valid = amount => Number.isFinite(amount) && amount >= 0 && amount <= 1e9 && Math.round(amount * 100) / 100 === amount
  if (!valid(opening?.all) || !valid(opening?.eur)) return null
  const balances = { all: opening.all, eur: opening.eur }
  if (valid(opening.spendingEur)) balances.spendingEur = opening.spendingEur
  if (valid(opening.spendingAll)) balances.spendingAll = opening.spendingAll
  if (Number.isSafeInteger(opening.balanceAfter) && opening.balanceAfter >= 0) balances.balanceAfter = opening.balanceAfter
  return balances
}

export async function api(req, store, opening = null) {
  const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
  if (!['GET', 'POST'].includes(req.method) || req.headers.get('x-summit') !== '1') return reply('Invalid request.', 403)
  const rows = await store.all()
  if (req.method === 'GET') return reply({ rows, opening })
  let saved
  try {
    const { version, entry } = await req.json()
    if (version !== rows.length) return reply('The ledger changed. Review the updated month and try again.', 409)
    saved = { ...validate(rows, entry, undefined, opening ?? undefined), recorded: new Date().toISOString() }
  } catch (error) {
    return reply(error.message, 400)
  }
  if (!await store.append(rows.length + 1, JSON.stringify(saved))) return reply('The ledger changed. Review the updated month and try again.', 409)
  return reply({ rows: [...rows, saved], opening })
}
