import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { api, parseOpening } from './api.mjs'

const port = Number(process.env.SUMMIT_SIMPLE_PORT || 4193)
const hostname = '127.0.0.1'
const origin = `http://${hostname}:${port}`
const path = name => new URL(name, import.meta.url)
const db = new DatabaseSync(process.env.SUMMIT_SIMPLE_DB || path('./local.sqlite'))
db.exec(readFileSync(path('./schema.sql'), 'utf8'))
const read = db.prepare('SELECT body FROM entries ORDER BY seq')
const insert = db.prepare('INSERT OR IGNORE INTO entries VALUES (?, ?)')
const store = {
  all: () => read.all().map(row => JSON.parse(row.body)),
  append: (index, body) => insert.run(index, body).changes
}
const mime = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript', '.gz': 'application/gzip' }
createServer(async (req, res) => {
  try {
    if (req.headers.host !== `${hostname}:${port}`) throw new Error()
    const url = new URL(req.url, origin)
    if (url.pathname === '/api') {
      if (req.method === 'POST' && req.headers.origin !== origin) {
        res.writeHead(403).end()
        return
      }
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const response = await api(new Request(url, {
        headers: req.headers, method: req.method, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined
      }), store, parseOpening(process.env.SUMMIT_OPENING))
      res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text())
      return
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (!/^(?:ocr\/)?[a-z0-9.-]+$/i.test(name) || !Object.hasOwn(mime, extname(name))) throw new Error()
    const body = readFileSync(path('./public/' + name))
    res.writeHead(200, {
      'Content-Type': mime[extname(name)], 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'"
    }).end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, hostname, () => console.log(origin))
