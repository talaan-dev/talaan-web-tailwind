// Serves dist/ the way Talaan will (docs/API-NEEDS.md): /ui static files, SPA fallback,
// the exact security headers, and a fresh 128-bit style nonce per index.html response.
// NONCE=off tests Carl's alternative: no nonce, our own CSS scroll lock.
// API_TARGET=http://host:port forwards /ui/api/* to a real Talaan (the real-server e2e), presenting
// Talaan's own Origin only for requests from this server's pages, like the Vite dev proxy.
import { createServer, request } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { extname, join, normalize } from 'node:path'

const root = join(import.meta.dirname, '..', 'dist')
const useNonce = process.env.NONCE !== 'off'
const index = await readFile(join(root, 'index.html'), 'utf8')
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const csp = (n) =>
  `default-src 'none'; script-src 'self'; style-src 'self'${n ? ` 'nonce-${n}'` : ''}; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`
const common = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
}

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  if (!path.startsWith('/ui')) return res.writeHead(302, { location: '/ui/' }).end()
  if (process.env.API_TARGET && path.startsWith('/ui/api/')) return forward(req, res, process.env.API_TARGET)
  const rel = normalize(path.slice(3)).replace(/^(\.\.[/\\])+/, '')
  const nonce = useNonce ? randomBytes(16).toString('base64') : ''
  if (rel !== '/' && extname(rel)) {
    try {
      const body = await readFile(join(root, rel))
      const immutable = rel.startsWith('/assets/')
      return res.writeHead(200, { ...common, 'content-security-policy': csp(''), 'content-type': types[extname(rel)] ?? 'application/octet-stream',
        'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-store' }).end(body)
    } catch {
      return res.writeHead(404, { ...common, 'content-type': 'text/plain' }).end('not found')
    }
  }
  res.writeHead(200, { ...common, 'content-security-policy': csp(nonce), 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(index.replace('__CSP_NONCE__', nonce))
}).listen(Number(process.env.PORT ?? 4173), '127.0.0.1')

function forward(req, res, target) {
  const t = new URL(target)
  const headers = { ...req.headers, host: t.host }
  if (req.headers.origin && req.headers.origin === `http://${req.headers.host}`) headers.origin = t.origin
  const up = request({ host: t.hostname, port: t.port, method: req.method, path: req.url, headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers)
    r.pipe(res)
  })
  up.on('error', () => res.writeHead(502, { 'content-type': 'text/plain' }).end('Talaan is not reachable'))
  req.pipe(up)
}
