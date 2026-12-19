// Локальный запуск без внешних зависимостей. Публикуется только dist.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

const mime = {
  '.html':'text/html', '.css':'text/css', '.mjs':'text/javascript',
  '.js':'text/javascript', '.woff':'font/woff', '.svg':'image/svg+xml',
  '.pdf':'application/pdf', '.csv':'text/csv', '.png':'image/png', '.webp':'image/webp', '.json':'application/json', '.txt':'text/plain'
}
const root = new URL('./dist/', import.meta.url)
const port = Number(process.env.PORT ?? 4173)
createServer(async (req, res) => {
  try {
    const {pathname} = new URL(req.url, 'http://localhost')
    const name = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1))
    if (name.split('/').some(part => !/^[a-z0-9][a-z0-9_.-]*$/i.test(part))) throw Error()
    const content = await readFile(new URL(name, root))
    res.writeHead(200, {
      'Content-Type': mime[extname(name)] || 'application/octet-stream',
      'X-Content-Type-Options':'nosniff'
    })
    res.end(content)
  } catch {
    res.writeHead(404, {'Content-Type':'text/plain; charset=utf-8'})
    res.end('Файл не найден')
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
