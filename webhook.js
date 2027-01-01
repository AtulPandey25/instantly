import { createServer } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { chat } from './chat.js'

export function webhook(config, send) {
  const answer = chat(config.MODE, true)
  const seen = new Map()
  const queues = new Map()
  const cleanup = setInterval(() => {
    for (const [id, time] of seen)
      if (time < Date.now() - 86400000) seen.delete(id)
  }, 60000)
  cleanup.unref()
  async function handle(m) {
    if (!m.id || !m.from || seen.has(m.id)) return
    const pending = (queues.get(m.from) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        if (seen.has(m.id)) return
        const body = await answer(m)
        await send(m.from, body)
        seen.set(m.id, Date.now())
      })
    queues.set(m.from, pending)
    try {
      await pending
    } finally {
      if (queues.get(m.from) === pending) queues.delete(m.from)
    }
  }
  return createServer(async (req, res) => {
    const end = (status, body = '') =>
      res.writeHead(status, { 'content-type': 'text/plain' }).end(body)
    if (!req.url.startsWith('/webhook')) return end(404)
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname !== '/webhook') return end(404)
    if (req.method === 'GET') {
      const q = url.searchParams
      if (
        q.get('hub.mode') === 'subscribe' &&
        q.get('hub.verify_token') === config.WA_VERIFY_TOKEN
      )
        return end(200, q.get('hub.challenge'))
      return end(403)
    }
    if (req.method !== 'POST') return end(405)
    try {
      const chunks = []
      let size = 0
      for await (const c of req) {
        if ((size += c.length) > 1048576) return end(413)
        chunks.push(c)
      }
      const raw = Buffer.concat(chunks)
      const expected = Buffer.from(
        'sha256=' +
          createHmac('sha256', config.WA_APP_SECRET).update(raw).digest('hex'),
      )
      const signature = Buffer.from(req.headers['x-hub-signature-256'] || '')
      if (
        expected.length !== signature.length ||
        !timingSafeEqual(signature, expected)
      )
        return end(403)
      const event = JSON.parse(raw)
      for (const entry of event.entry || [])
        for (const { value } of entry.changes || []) {
          if (value?.metadata?.phone_number_id !== config.WA_PHONE_ID) continue
          for (const m of value.messages || []) await handle(m)
        }
      end(200)
    } catch {
      end(500)
    }
  })
}
