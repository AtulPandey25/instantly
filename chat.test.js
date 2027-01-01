import test from 'node:test'
import assert from 'node:assert/strict'
import { chat, outgoing } from './chat.js'
test('button flow, edits, stale selection and one-time simulation', async () => {
  const reply = chat('demo', true)
  const say = (body) => reply({ from: 'customer', text: { body } })
  const click = (button) =>
    reply({ from: 'customer', interactive: { button_reply: button } })
  const welcome = await say('hi')
  const list = await click(welcome.buttons[0])
  assert.match(list.body, /Zepto/)
  assert.equal(outgoing('customer', list).interactive.action.buttons.length, 3)
  const revised = await say('change 1 to 2kg rice')
  assert.match(revised.body, /2000 g rice/)
  assert.match(await click(list.buttons[0]), /expired/)
  await say('remove 1')
  assert.doesNotMatch(await say('edit'), /^\d+\. .*rice/m)
  const added = await say('add 1kg apple')
  const review = await click(added.buttons[0])
  assert.match(review.body, /Apple/)
  assert.match(await click(review.buttons[0]), /No money collected/)
  assert.match(await click(review.buttons[0]), /expired/)
})
test('no payment simulation in live mode', async () => {
  assert.match(
    await chat('live')({ from: 'abc', text: { body: 'confirm' } }),
    /No order placed/,
  )
})
