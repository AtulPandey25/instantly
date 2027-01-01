import { test } from 'node:test'
import assert from 'node:assert/strict'
import { search, select } from './search.js'
test('partner request includes location, rejects unrelated checkout domains, handles outage', async (t) => {
  process.env.PARTNERS_FILE = 'partners.example.json'
  process.env.BLINKIT_FEED_TOKEN = 'test'
  delete process.env.SWIGGY_IM_TOKEN
  const location = { latitude: 12, longitude: 77 }
  let payload
  const mock = t.mock.method(globalThis, 'fetch', async (_, opts) => {
    payload = JSON.parse(opts.body)
    return Response.json({
      offers: [
        {
          name: 'Tomato',
          grams: 500,
          paise: 1200,
          url: 'https://blinkit.com.example.org/fake',
        },
      ],
    })
  })
  const report = await search('tomato', location, 'live')
  assert.deepEqual(payload, {
    ...location,
    query: 'tomato',
    category: 'grocery',
  })
  assert.equal(report.results[0].total, 2400)
  assert.match(select(report, 1), /manually/)
  assert.doesNotMatch(select(report, 1), /example.org/)
  mock.mock.mockImplementation(async () => new Response('', { status: 503 }))
  const failed = await search('tomato', location, 'live')
  assert.deepEqual(failed.results, [])
  assert.deepEqual(failed.coverage, ['Blinkit unavailable'])
})
