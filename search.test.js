import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mapSwiggy, search } from './search.js'
test('maps approved price units, pack limits and restaurant ratings', () => {
  const products = [
    {
      inStock: true,
      isAvail: true,
      variations: [
        {
          displayName: 'Tomato',
          quantityDescription: '0.5 kg',
          isInStockAndAvailable: true,
          maxQuantity: 3,
          price: { offerPrice: 19 },
        },
      ],
    },
  ]
  const [o] = mapSwiggy({ products }, false, 'INR')
  assert.deepEqual([o.grams, o.paise, o.max], [500, 1900, 3])
  const [dish] = mapSwiggy(
    {
      dishes: [
        {
          name: 'Roll',
          restaurantName: 'A',
          restaurantRating: 4.2,
          inStock: true,
          price: 9500,
        },
      ],
    },
    true,
    'PAISE',
  )
  assert.equal(dish.rating, 4.2)
  assert.throws(() => mapSwiggy({ products }, false))
})
test('live mode never substitutes fictional offers', async () => {
  await assert.rejects(
    search('tomato', { latitude: 12, longitude: 77 }, 'live'),
    /No live providers/,
  )
})
test('MCP comparison and handoff over stdio', async () => {
  const client = new Client({ name: 'test', version: '1' })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['mcp.js'],
        env: { MODE: 'demo' },
      }),
    )
    const r = await client.callTool({
      name: 'compare',
      arguments: { input: 'tomato 750g' },
    })
    assert.equal(r.structuredContent.results[0].total, 3000)
    const selected = await client.callTool({
      name: 'checkout',
      arguments: { id: r.structuredContent.id, choice: 1 },
    })
    assert.match(selected.content[0].text, /No order placed/)
    const cart = await client.callTool({
      name: 'compare',
      arguments: { input: '2kg rice, 1kg apple' },
    })
    assert.equal(cart.structuredContent.results[0].orders.length, 2)
  } finally {
    await client.close()
  }
})
