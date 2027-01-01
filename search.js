import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { readFileSync } from 'node:fs'
import { parse, rank, samples, offer, InputError } from './compare.js'

export function mapSwiggy(data, food, unit) {
  if (!['INR', 'PAISE'].includes(unit)) throw Error('Confirm price units')
  const price = (n) => Math.round(n * (unit === 'INR' ? 100 : 1))
  if (food)
    return data.dishes
      .filter((d) => d.inStock && d.price > 0 && d.restaurantName)
      .map((d) => ({
        provider: 'Swiggy',
        name: d.name,
        restaurant: d.restaurantName,
        storeId: d.restaurantId,
        rating: d.restaurantRating,
        paise: price(d.price),
      }))
  return data.products
    .filter((p) => p.inStock && p.isAvail)
    .flatMap((p) =>
      p.variations.flatMap((v) => {
        const m = v.quantityDescription
          ?.trim()
          .match(/^(\d+(?:\.\d+)?)\s*(kg|g|gm|grams?|ml|l|pcs?|pieces?)$/i)
        if (!m || !v.isInStockAndAvailable) return []
        return [
          {
            provider: 'Instamart',
            name: v.displayName || p.displayName,
            [/^p/i.test(m[2])
              ? 'pieces'
              : /^(ml|l)/i.test(m[2])
                ? 'ml'
                : 'grams']: Math.round(
              Number(m[1]) * (/^(kg|l)$/i.test(m[2]) ? 1000 : 1),
            ),
            max: v.maxQuantity,
            paise: price(v.price.offerPrice),
          },
        ]
      }),
    )
}

async function swiggy(args, food, token, unit) {
  const client = new Client({ name: 'instantly', version: '0.1.0' })
  const transport = new StreamableHTTPClientTransport(
    new URL('https://mcp.swiggy.com/' + (food ? 'food' : 'im')),
    {
      requestInit: {
        headers: { Authorization: 'Bearer ' + token },
        redirect: 'error',
      },
    },
  )
  const options = { signal: AbortSignal.timeout(9000) }
  try {
    await client.connect(transport, options)
    const response = await client.callTool(
      {
        name: food ? 'search_restaurants' : 'search_products',
        arguments: args,
      },
      undefined,
      options,
    )
    if (response.isError) throw Error('Unavailable')
    const body =
      response.structuredContent ?? JSON.parse(response.content[0].text)
    if (body.success === false) throw Error('Unavailable')
    return mapSwiggy(body.data ?? body, food, unit)
  } finally {
    await client.close()
  }
}

async function partner(p, args) {
  const url = new URL(p.endpoint)
  if (url.protocol !== 'https:' || !process.env[p.tokenEnv])
    throw Error('Check configuration')
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      authorization: 'Bearer ' + process.env[p.tokenEnv],
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ...args, category: p.category }),
  })
  if (!res.ok) throw Error('Unavailable')
  return (await res.json()).offers.map((o) =>
    offer.parse({ ...o, provider: p.provider }),
  )
}

export async function search(
  input,
  location,
  mode = process.env.MODE || 'demo',
) {
  const request = typeof input === 'string' ? parse(input) : input
  if (mode === 'demo') return { mode, request, results: rank(request, samples) }
  if (mode !== 'live') throw Error('Unknown MODE')
  const latitude = location?.latitude ?? Number(process.env.LATITUDE || NaN)
  const longitude = location?.longitude ?? Number(process.env.LONGITUDE || NaN)
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180))
    throw new InputError('Share a delivery location first.')
  const args = { latitude, longitude, query: request.query }
  const food = request.category === 'food'
  const key = food ? 'FOOD' : 'IM'
  const token = process.env['SWIGGY_' + key + '_TOKEN']
  const jobs = []
  if (token)
    jobs.push([
      food ? 'Swiggy' : 'Instamart',
      () => swiggy(args, food, token, process.env['SWIGGY_' + key + '_UNIT']),
    ])
  if (process.env.PARTNERS_FILE) {
    const partners = JSON.parse(readFileSync(process.env.PARTNERS_FILE, 'utf8'))
    for (const p of partners)
      if (p.category === request.category)
        jobs.push([p.provider, () => partner(p, args)])
  }
  if (!jobs.length)
    throw new InputError(
      'No live providers configured for ' + request.category + '.',
    )
  const settled = await Promise.allSettled(jobs.map(([, run]) => run()))
  const coverage = settled.map(
    (r, i) => jobs[i][0] + (r.status === 'fulfilled' ? '' : ' unavailable'),
  )
  const results = rank(
    request,
    settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
  )
  return { mode, request, coverage, results }
}

export function select(report, index) {
  const o = report.results[index - 1]
  if (!o) throw new InputError('Choose a listed number.')
  const summary = [
    o.provider,
    o.restaurant,
    o.name,
    o.packs +
      ' × ' +
      (o.grams
        ? o.grams + 'g'
        : o.ml
          ? o.ml + 'ml'
          : o.pieces
            ? o.pieces + 'pc'
            : 'portion'),
    '₹' + (o.total / 100).toFixed(2) + ' before fees',
  ]
    .filter(Boolean)
    .join(' • ')
  if (report.mode === 'demo')
    return (
      'DEMO • ' +
      summary +
      '\nNo order placed. Sample items cannot be purchased.'
    )
  return (
    summary +
    '\n' +
    (o.checkout
      ? 'Open merchant link'
      : 'Search manually in the merchant app') +
    ', verify quantity, address and final price, then order and pay there. No order placed here.\n' +
    (o.checkout || o.home)
  )
}
