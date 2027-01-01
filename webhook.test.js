import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import { webhook } from './webhook.js'
import { chat } from './chat.js'
test('live chat requests explicit location and clears it', async () => {
  const reply = chat('live')
  const ask = () => reply({ from: '1', text: { body: 'roll' } })
  assert.match(await ask(), /Share/)
  assert.match(
    await reply({ from: '1', location: { latitude: 12, longitude: 77 } }),
    /Location set/,
  )
  await reply({ from: '1', text: { body: 'clear' } })
  assert.match(await ask(), /Share/)
})
test('challenge, signatures, duplicates, session isolation and selection', async (t) => {
  const sent = []
  const server = webhook(
    { WA_VERIFY_TOKEN: 'test', WA_APP_SECRET: 'secret', WA_PHONE_ID: '42' },
    async (to, msg) => sent.push(msg.body ?? msg),
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/webhook'
  assert.equal(
    await (
      await fetch(
        url + '?hub.mode=subscribe&hub.verify_token=test&hub.challenge=123',
      )
    ).text(),
    '123',
  )
  function post(id, from, input, key = 'secret') {
    const value = {
      metadata: { phone_number_id: '42' },
      messages: [{ id, from, text: { body: input } }],
    }
    const body = JSON.stringify({ entry: [{ changes: [{ value }] }] })
    const signature =
      'sha256=' + createHmac('sha256', key).update(body).digest('hex')
    return fetch(url, {
      method: 'POST',
      body,
      headers: { 'x-hub-signature-256': signature },
    })
  }
  assert.equal((await post('a', '1', 'roll', 'wrong')).status, 403)
  await Promise.all([post('a', '1', 'roll'), post('a', '1', 'roll')])
  await post('b', '2', '1')
  await post('c', '1', '1')
  assert.equal(sent.length, 3)
  assert.match(sent[0], /Toing/)
  assert.match(sent[1], /Search again/)
  assert.match(sent[2], /No order placed/)
})
