import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { chat } from './chat.js'
const answer = chat('demo', true)
const page = readFileSync(new URL('preview.html', import.meta.url))
const port = Number(process.env.PREVIEW_PORT || 4318)
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.url === '/' && req.method === 'GET') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.end(page)
  }
  if (
    req.url !== '/chat' ||
    req.method !== 'POST' ||
    req.headers['content-type'] !== 'application/json'
  ) {
    res.writeHead(404).end()
    return
  }
  try {
    let data = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      data += chunk
      if (data.length > 4096) return res.writeHead(413).end()
    }
    const { from, input, id } = JSON.parse(data)
    if (
      typeof from !== 'string' ||
      typeof input !== 'string' ||
      input.length > 800
    )
      throw Error()
    const reply = await answer({
      from,
      text: { body: input },
      interactive: id ? { button_reply: { id } } : undefined,
    })
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(typeof reply === 'string' ? { body: reply } : reply))
  } catch {
    res.writeHead(400).end()
  }
}).listen(port, '127.0.0.1', () =>
  console.log('Instantly demo at http://127.0.0.1:' + port),
)
