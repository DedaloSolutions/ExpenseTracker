// Serve la build statica come farebbe Capacitor: i percorsi sconosciuti ricevono index.html
// Uso: serve.mjs porta [cartella] [sottopercorso]
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const [port, folder = '.output', base = '/'] = process.argv.slice(2)
const root = fileURLToPath(new URL(`../../${folder}/public`, import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2'
}

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')

  if (!pathname.startsWith(base))
    return response.writeHead(404).end()

  const path = normalize(join(root, decodeURIComponent(pathname.slice(base.length))))
  const file = path.startsWith(root + sep) && extname(path) ? path : join(root, 'index.html')

  try {
    const content = await readFile(file)
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(content)
  } catch {
    response.writeHead(404).end()
  }
}).listen(Number(port))
