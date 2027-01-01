import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, rank, samples } from './compare.js'
const find = (s) => rank(parse(s), samples)
test('rounds packs and compares per kg separately', () => {
  const [best] = find('750g tomatoes')
  assert.equal(best.packs, 3)
  assert.equal(best.total, 3000)
  assert.equal(best.perUnit, 4000)
  assert.equal(find('tomato')[0].provider, 'Blinkit')
  assert.equal(find('1.5 kg tomato under ₹50').length, 0)
})
test('rating and total budget', () => {
  assert.deepEqual(
    find('2 rolls rated 4+ under ₹200').map((o) => o.rating),
    [4.3, 4.6],
  )
  assert.equal(find('roll')[0].provider, 'Toing')
  assert.equal(find('veg roll').length, 1)
})
test('reject invalid amounts and unavailable inventory', () => {
  for (const s of ['0 rolls', 'tomato 0kg', 'roll 6+', '2 tomato 1kg'])
    assert.throws(() => parse(s))
  assert.deepEqual(rank(parse('tomato'), [{ ...samples[0], max: 1 }]), [])
})
