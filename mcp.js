import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { compare, review, summary } from './basket.js'
import { InputError } from './compare.js'
import { randomUUID } from 'node:crypto'

const server = new McpServer({ name: 'instantly', version: '0.1.0' })
const quotes = new Map()
function reply(text, data = {}, isError = false) {
  return { content: [{ type: 'text', text }], structuredContent: data, isError }
}
server.registerTool(
  'compare',
  {
    description:
      'Compare single items or baskets like 1kg tomato, 1L milk and 6 eggs. Live subtotals exclude fees. Try tomato 750g or 2 rolls rated 4+ under ₹200. Prefix other dishes with food. Demo offers are fictional.',
    inputSchema: {
      input: z.string().max(800),
      location: z
        .object({
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .optional(),
    },
  },
  async ({ input, location }) => {
    try {
      const report = await compare(input, location)
      report.results = report.results.slice(0, 5)
      const id = randomUUID()
      if (quotes.size >= 100) quotes.delete(quotes.keys().next().value)
      quotes.set(id, { report, until: Date.now() + 300000 })
      return reply(summary(report) + '\nQuote ' + id, { ...report, id })
    } catch (e) {
      return reply(
        e instanceof InputError ? e.message : 'Check provider configuration.',
        {},
        true,
      )
    }
  },
)
server.registerTool(
  'checkout',
  {
    description:
      'Review a numbered offer from compare. Returns merchant handoff instructions only. Never places an order.',
    inputSchema: { id: z.string(), choice: z.int().min(1).max(5) },
  },
  async ({ id, choice }) => {
    const q = quotes.get(id)
    if (!q || q.until < Date.now() || !q.report.results[choice - 1])
      return reply('Compare again or check selection.', {}, true)
    return reply(review(q.report, choice))
  },
)
await server.connect(new StdioServerTransport())
