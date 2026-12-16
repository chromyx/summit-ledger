import { validDate } from './ledger.mjs'

function amountFrom(text) {
  const matches = [...text.matchAll(/(?<!\w)\d+(?:[.,]\d+| \d{3}\b)*/g)]
  const last = matches.at(-1)?.[0]?.replaceAll(' ', '')
  if (!last) return null
  const decimal = last.match(/[.,](\d{1,2})$/)
  const normalized = decimal
    ? last.slice(0, decimal.index).replace(/[.,]/g, '') + '.' + decimal[1]
    : last.replace(/[.,]/g, '')
  const value = Number(normalized)
  return value > 0 && value <= 1e9 ? value : null
}

export function parseReceipt(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const candidates = []
  lines.forEach((line, index) => {
    if (/\b(?:sub\s*total|n[eë]n\s*total|tvsh|vat|tax|kusur|change|discount|cash)\b/i.test(line)) return
    const label = /\b(grand\s+total|amount\s+(?:paid|due)|total\s+(?:paid|due|to pay)|p[eë]r\s+(?:t[uë]\s+)?pag(?:uar|es[eë])|totali?|shuma)\b/i.exec(line)
    if (!label) return
    const right = line.slice(label.index + label[0].length).trim()
    const field = /\d/.test(right) ? right : lines[index + 1] ?? ''
    if (!/^[\s:|€A-Z]*\d[\d., ]*(?:\s*(?:ALL|EUR|LEK[ËE]?|€))?\s*$/iu.test(field)) return
    const n = amountFrom(field)
    if (!n) return
    const currency = /€|\bEUR\b/i.test(field) ? 'EUR' : /\bALL\b|\bLEK/i.test(field) ? 'ALL' : null
    candidates.push({ n, currency, priority: label[0].includes(' ') ? 2 : 1 })
  })

  const priority = Math.max(0, ...candidates.map(candidate => candidate.priority))
  const top = candidates.filter(candidate => candidate.priority === priority)
  const receiptCurrency = /€|\bEUR\b/i.test(text) && !/\bALL\b|\bLEK/i.test(text) ? 'EUR' : 'ALL'
  const best = top[0]
  const confident = best && top.every(candidate =>
    candidate.n === best.n && (candidate.currency ?? receiptCurrency) === (best.currency ?? receiptCurrency))

  const dated = text.match(/\b(?:20\d{2}-\d{2}-\d{2}|\d{1,2}[.\/-]\d{1,2}[.\/-]20\d{2})\b/g) ?? []
  const dates = new Set(dated.map(raw => {
    if (raw.startsWith('20') && validDate(raw)) return raw
    const [day, month, year] = raw.split(/[.\/-]/)
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  }).filter(validDate))
  return { n: confident ? best.n : null, currency: confident ? best.currency ?? receiptCurrency : 'ALL', date: dates.size === 1 ? [...dates][0] : null }
}

let library
function loadLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '/ocr/tesseract.min.js'
    script.onload = () => resolve(window.Tesseract)
    script.onerror = () => {
      script.remove()
      library = undefined
      reject(new Error('Scanner files could not load.'))
    }
    document.head.append(script)
  })
  return library
}

export async function scanReceipt(file, progress) {
  const tesseract = await loadLibrary()
  const options = {
    workerPath: new URL('/ocr/worker.min.js', location.origin).href,
    corePath: new URL('/ocr', location.origin).href,
    langPath: new URL('/ocr', location.origin).href,
    workerBlobURL: false,
    logger: progress
  }
  const worker = await tesseract.createWorker('eng+sqi', 1, options)
  try {
    const { data } = await worker.recognize(file)
    return data.text
  } finally {
    await worker.terminate()
  }
}
