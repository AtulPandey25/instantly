import { parse, InputError, money, format } from './compare.js'
import { search, select } from './search.js'

// Fictional delivery fee, minimum, coupon threshold, discount (rupees), ETA.
const terms = {
  Instamart: [12, 0, 150, 5, 14],
  Blinkit: [15, 0, 150, 10, 10],
  BigBasket: [20, 0, 0, 0, 35],
  Zepto: [10, 0, 180, 20, 18],
  Swiggy: [20, 80, 190, 15, 24],
  Zomato: [18, 80, 200, 20, 32],
  Toing: [10, 0, 0, 0, 23],
  EatSure: [14, 0, 0, 0, 28],
}
export function optimize(lists, mode, budget) {
  const missing = lists
    .filter((l) => !l.results.length)
    .map((l) => l.request.query)
  if (missing.length) return { missing, results: [] }
  if (lists.reduce((n, l) => n * l.results.length, 1) > 100000)
    throw new InputError(
      'Too many combinations. Narrow the product names or shorten the list.',
    )
  const best = new Map()
  function visit(lines) {
    if (lines.length < lists.length) {
      for (const o of lists[lines.length].results) visit([...lines, o])
      return
    }
    const groups = new Map()
    for (const o of lines) {
      const key = JSON.stringify([o.provider, o.storeId || o.restaurant])
      if (!groups.has(key))
        groups.set(key, {
          provider: o.provider,
          restaurant: o.restaurant,
          lines: [],
          subtotal: 0,
        })
      const group = groups.get(key)
      group.lines.push(o)
      group.subtotal += o.total
    }
    const orders = [...groups.values()]
    let total = 0,
      eta = 0
    for (const g of orders) {
      if (mode === 'demo') {
        const [fee, min, threshold, off, minutes] = terms[g.provider]
        if (g.subtotal < min * 100) return
        g.fees = fee * 100
        g.discount = g.subtotal >= threshold * 100 ? off * 100 : 0
        g.minutes = minutes
        eta = Math.max(eta, minutes)
      }
      g.total = g.subtotal + (g.fees || 0) - (g.discount || 0)
      total += g.total
    }
    const key = JSON.stringify([...groups.keys()].sort())
    if (!best.has(key) || best.get(key).total > total)
      best.set(key, { orders, total, eta: eta || undefined })
  }
  visit([])
  const all = [...best.values()].sort(
    (a, b) => a.total - b.total || a.orders.length - b.orders.length,
  )
  const ok = all.filter((c) => budget == null || c.total <= budget)
  const single = ok.find((c) => c.orders.length === 1)
  const split = ok.find((c) => c.orders.length > 1)
  const fastest =
    mode === 'demo' ? [...ok].sort((a, b) => a.eta - b.eta)[0] : undefined
  const results = [
    ...new Set(
      [
        ok[0],
        single,
        split,
        fastest,
        ...ok.filter((c) => c.orders.length === 1),
        ...ok,
      ].filter(Boolean),
    ),
  ]
    .slice(0, 5)
    .sort((a, b) => a.total - b.total)
  return { results, lowest: all[0]?.total, fastest: fastest?.eta }
}

export async function compare(
  input,
  location,
  mode = process.env.MODE || 'demo',
) {
  const parts = input.trim().split(/\s*(?:[,;\n]|\band\b|\s\+\s)\s*/i)
  if (parts.length === 1) return search(input, location, mode)
  if (parts.length > 8 || parts.some((p) => !p))
    throw new InputError('Send 2–8 items separated by commas.')
  const cap = parts
    .at(-1)
    .match(
      /\s+(?:under|within|budget|below)\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)$/i,
    )
  const budget = cap ? Math.round(Number(cap[1]) * 100) : undefined
  if (cap) parts[parts.length - 1] = parts.at(-1).slice(0, cap.index)
  const merged = new Map()
  for (const part of parts) {
    const r = parse(part)
    if (r.budget != null)
      throw new InputError(
        'Put the basket budget at the end, like tomato, milk under ₹150.',
      )
    const key = JSON.stringify([r.query, r.unit, r.rating])
    if (merged.has(key)) merged.get(key).amount += r.amount
    else merged.set(key, r)
  }
  const lists = await Promise.all(
    [...merged.values()].map((r) => search(r, location, mode)),
  )
  const coverage = [...new Set(lists.flatMap((l) => l.coverage || []))]
  return {
    basket: true,
    mode,
    parts,
    budget,
    coverage,
    requests: lists.map((l) => l.request),
    ...optimize(lists, mode, budget),
  }
}

function label(g) {
  return g.provider + (g.restaurant ? ' · ' + g.restaurant : '')
}
export function summary(r) {
  if (!r.basket) return format(r)
  const lines = [
    r.mode === 'demo'
      ? 'DEMO • fictional prices, fees and offers'
      : 'Live • subtotals only, fees and discounts unknown\n' +
        r.coverage.join(', '),
    r.requests.map((i) => i.amount + ' ' + i.unit + ' ' + i.query).join(' · ') +
      (r.budget != null ? ' • Budget ' + money(r.budget) : ''),
  ]
  if (r.missing)
    lines.push(
      'Missing: ' +
        r.missing.join(', ') +
        '. No complete basket. Replace or remove the missing items.',
    )
  else if (!r.results.length)
    lines.push(
      r.lowest
        ? 'Over budget. Lowest complete basket ' + money(r.lowest) + '.'
        : 'No complete cart meets store minimums.',
    )
  else {
    r.results.forEach((c, i) => {
      const tags = [
        !i ? 'Lowest' : '',
        c.eta && c.eta === r.fastest ? 'Fastest' : '',
      ].filter(Boolean)
      lines.push(
        i +
          1 +
          '. ' +
          money(c.total) +
          ' • ' +
          c.orders.map(label).join(' + ') +
          (c.eta ? ' • ' + c.eta + ' min' : '') +
          (tags.length ? ' · ' + tags.join(' / ') : ''),
      )
    })
    const one = r.results.find((c) => c.orders.length === 1)
    if (one && one.total > r.results[0].total)
      lines.push(
        'Split orders save ' +
          money(one.total - r.results[0].total) +
          ' over the best single order.',
      )
  }
  return lines.join('\n')
}
export function review(r, n) {
  if (!r.basket) return select(r, n)
  const cart = r.results[n - 1]
  if (!cart) throw new InputError('Choose a listed number.')
  const demo = r.mode === 'demo'
  const lines = [
    demo ? 'DEMO • Review basket' : 'Review • fees and discounts unknown',
  ]
  for (const g of cart.orders) {
    lines.push(
      '\n' +
        label(g) +
        (g.lines[0].rating ? ' ★ ' + g.lines[0].rating : '') +
        ' • ' +
        money(g.total),
    )
    for (const o of g.lines)
      lines.push(
        o.packs +
          ' × ' +
          o.name +
          (o.grams
            ? ' ' + o.grams + 'g'
            : o.ml
              ? ' ' + o.ml + 'ml'
              : o.pieces
                ? ' ' + o.pieces + 'pc'
                : '') +
          ' — ' +
          money(o.total),
      )
    if (demo)
      lines.push(
        'Fees ' +
          money(g.fees) +
          ' · Discount −' +
          money(g.discount) +
          ' · ' +
          g.minutes +
          ' min',
      )
    else lines.push('Manual checkout: ' + g.lines[0].home)
  }
  lines.push(
    '\n' +
      (demo ? 'Total ' : 'Subtotal ') +
      money(cart.total) +
      ' • ' +
      cart.orders.length +
      (cart.orders.length === 1 ? ' delivery' : ' deliveries'),
    'No order placed.',
  )
  return lines.join('\n')
}
