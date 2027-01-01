import { z } from 'zod'

export const shops = {
  Instamart: 'www.swiggy.com/instamart',
  Blinkit: 'blinkit.com',
  BigBasket: 'www.bigbasket.com',
  Zepto: 'www.zepto.com',
  Swiggy: 'www.swiggy.com',
  Zomato: 'www.zomato.com',
  EatSure: 'www.eatsure.com',
  Toing: 'www.toingit.com',
}
export const offer = z
  .object({
    provider: z.enum(Object.keys(shops)),
    name: z.string().min(1).max(140),
    paise: z.int().positive().max(100000000),
    grams: z.int().positive().optional(),
    restaurant: z.string().min(1).max(100).optional(),
    rating: z.number().min(0).max(5).optional(),
    max: z.int().nonnegative().optional(),
    url: z.url().optional(),
  })
  .refine((o) => Boolean(o.grams) !== Boolean(o.restaurant))

export const samples = [
  ['Instamart', 'Local tomato', 18, 500],
  ['Blinkit', 'Hybrid tomato', 32, 1000],
  ['BigBasket', 'Local tomato', 10, 250],
  ['Zepto', 'Organic tomato', 24, 500],
  ['Blinkit', 'Red onion', 21, 500],
  ['Zepto', 'Onion', 38, 1000],
  ['Swiggy', 'Egg roll', 89, 0, 'Roll Corner', 4.3],
  ['Zomato', 'Paneer roll', 99, 0, 'Wrap House', 4.6],
  ['EatSure', 'Chicken roll', 119, 0, 'Spice Kitchen', 4.7],
  ['Toing', 'Veg roll', 69, 0, 'Street Bites', 3.9],
  ['Swiggy', 'Veg biryani', 149, 0, 'Rice Bowl', 4.2],
  ['Zomato', 'Veg biryani', 165, 0, 'Pot Kitchen', 4.5],
].map(([provider, name, rs, g, restaurant, rating]) =>
  offer.parse({
    provider,
    name,
    paise: rs * 100,
    grams: g || undefined,
    restaurant,
    rating,
  }),
)

export class InputError extends Error {}
export function parse(input) {
  let s = input.toLowerCase().trim()
  const take = (re) => {
    const match = s.match(re)
    if (!match) return
    s = s.replace(re, ' ')
    return Number(match[1])
  }
  const budget = take(
    /(?:under|within|budget|below|₹|rs\.?)\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)\b/,
  )
  const rating =
    take(/(?:rated?|rating)\s*(\d(?:\.\d+)?)\+?/) ?? take(/(\d(?:\.\d+)?)\+/)
  const weight = s.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|grams?)\b/)
  if (weight) s = s.replace(weight[0], ' ')
  const grams =
    weight &&
    Math.round(Number(weight[1]) * (weight[2].startsWith('k') ? 1000 : 1))
  const count = take(/\b(\d+)\s*(?:pieces?|pcs?)?\b/)
  const category =
    /\bgrocery\b/.test(s) || weight
      ? 'grocery'
      : /\b(food|rolls?|biryani|pizza|burger|dosa|momos?|wraps?)\b/.test(s) ||
          count != null ||
          rating != null
        ? 'food'
        : 'grocery'
  const query = s
    .replace(
      /\b(i|want|order|please|find|me|cheapest|food|grocery|for|of|buy)\b/g,
      ' ',
    )
    .replace(/\btomatoes\b/g, 'tomato')
    .replace(/\b(roll|onion|burger|pizza)s\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  if (
    !query ||
    /(?:^|\s)(?:under|below|within|budget|rated|rating)(?:\s|$)/.test(query) ||
    input.length > 180 ||
    /[\d₹+.-]/.test(query) ||
    (weight && count != null) ||
    (category === 'grocery' && (count != null || rating != null)) ||
    (grams ?? 1) < 1 ||
    grams > 100000 ||
    (count ?? 1) < 1 ||
    count > 100 ||
    rating > 5 ||
    (budget ?? 1) <= 0 ||
    budget > 1000000
  )
    throw new InputError(
      'Try tomato 500g under ₹50 or 2 rolls rated 4+ under ₹200.',
    )
  return {
    query,
    category,
    amount: grams ?? count ?? (category === 'food' ? 1 : 1000),
    rating,
    budget,
  }
}

export function rank(request, rows) {
  const { category, amount, query, rating, budget } = request
  const results = []
  for (const row of rows) {
    const parsed = offer.safeParse(row)
    if (!parsed.success) continue
    const o = parsed.data
    if (
      (category === 'grocery') !== Boolean(o.grams) ||
      (rating && (o.rating ?? 0) < rating)
    )
      continue
    const words = o.name.toLowerCase().split(/[^\p{L}\p{M}\d]+/u)
    if (
      !query
        .split(' ')
        .every(
          (q) =>
            words.includes(q) ||
            words.includes(q + 's') ||
            (q === 'tomato' && words.includes('tomatoes')),
        )
    )
      continue
    const packs = Math.ceil(amount / (o.grams || 1))
    const total = packs * o.paise
    if (packs > o.max || total > Math.round(budget * 100)) continue
    const perUnit = Math.round(o.paise * (o.grams ? 1000 / o.grams : 1))
    const { url, ...item } = o
    const home = new URL('https://' + shops[o.provider])
    const link = url && new URL(url)
    const checkout =
      link && link.origin === home.origin && !link.username && !link.password
        ? link.href
        : undefined
    results.push({ ...item, packs, total, perUnit, checkout, home: home.href })
  }
  return results.sort(
    (a, b) =>
      a.total - b.total ||
      (b.rating || 0) - (a.rating || 0) ||
      a.perUnit - b.perUnit,
  )
}

const money = (n) => '₹' + (n / 100).toFixed(2).replace(/\.00$/, '')
export function format({ request: r, results, mode, coverage }) {
  const lines = [
    mode === 'demo'
      ? 'DEMO • fictional offers'
      : 'Live search • ' + coverage.join(', '),
    r.query +
      ' • ' +
      r.amount +
      (r.category === 'food' ? ' portions' : 'g') +
      ' • before fees and discounts',
  ]
  results.slice(0, 5).forEach((o, i) => {
    const detail = o.grams
      ? o.packs + ' × ' + o.grams + 'g • ' + money(o.perUnit) + '/kg'
      : o.restaurant +
        ' • ' +
        (o.rating ? o.rating + '★' : 'unrated') +
        ' • ' +
        o.packs +
        ' × ' +
        money(o.perUnit)
    lines.push(
      i +
        1 +
        '. ' +
        o.provider +
        ' • ' +
        o.name +
        ' • ' +
        money(o.total) +
        '\n' +
        detail,
    )
  })
  if (!results.length)
    lines.push('No matching offers. Try another item or adjust the filters.')
  return lines.join('\n')
}
