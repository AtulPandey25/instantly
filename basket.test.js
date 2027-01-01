import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, review, summary, optimize } from './basket.js'
const run = (s) => compare(s, undefined, 'demo')
test('whole basket applies one fee and one coupon; compares split and fastest', async () => {
  const r = await run('I need 1kg tomato, 2kg potato, 1L milk and 6 eggs')
  assert.equal(r.results[0].total, 18800)
  assert.equal(r.results[0].orders[0].provider, 'Zepto')
  assert.equal(r.fastest, 10)
  assert.ok(r.results.some((c) => c.orders.length > 1))
  assert.match(review(r, 1), /2 × Milk 500ml/)
})
test('split savings after fees; duplicate requests merge', async () => {
  const r = await run('2kg rice, apple 500g, apple 500g')
  assert.equal(r.results[0].orders.length, 2)
  assert.equal(r.requests[1].amount, 1000)
  assert.match(summary(r), /Split orders save/)
})
test('no partial carts or over-budget recommendations', async () => {
  assert.deepEqual((await run('milk, unknown')).missing, ['unknown'])
  assert.equal((await run('milk, eggs under ₹30')).results.length, 0)
})
test('restaurant orders stay separate and live search never invents fees', async () => {
  const r = await run('egg roll, veg biryani')
  const live = optimize(
    r.results[0].orders.map((g) => ({ results: g.lines })),
    'live',
  )
  assert.equal(live.results[0].orders[0].fees, undefined)
  assert.equal(live.results[0].eta, undefined)
  assert.ok(r.results.every((c) => c.orders.length === 2))
})
