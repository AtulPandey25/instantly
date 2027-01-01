import { randomUUID } from 'node:crypto'
import { InputError } from './compare.js'
import { compare, summary, review } from './basket.js'

const help =
  'Welcome to Instantly!\nSend your list in one message, or start with one item and type ADD milk.\n\nTry 1kg tomato, 2kg potato, 1L milk and 6 eggs under ₹220\nOr 2 rolls rated 4+ under ₹200\n\nEDIT shows your list. CLEAR resets it.'
export function chat(mode = 'demo', rich = false) {
  const sessions = new Map()
  const cleanup = setInterval(() => {
    for (const [id, s] of sessions)
      if (s.until <= Date.now()) sessions.delete(id)
  }, 60000)
  cleanup.unref()
  return async function answer({ from, text, location, interactive }) {
    let input = text?.body?.trim() || ''
    const session = sessions.get(from)
    const s = session?.until > Date.now() ? session : {}
    const save = (state) =>
      sessions.set(from, { ...state, until: Date.now() + 300000 })
    const action = interactive?.button_reply?.id
    if (action) {
      const [id, command] = action.split(':')
      if (!s.id || id !== s.id)
        return 'That button has expired. Type CART to refresh or send a new list.'
      input = command || ''
    }
    const command = input.toLowerCase()
    if (['clear', 'cancel'].includes(command)) {
      sessions.delete(from)
      return 'Session cleared. No order placed.'
    }
    if (location && mode === 'live') {
      const { latitude, longitude } = location
      save({ location: { latitude, longitude } })
      return 'Location set. Send your shopping list. CLEAR forgets this location.'
    }
    if (!input || ['hi', 'hello', 'start', 'help'].includes(command)) {
      if (mode === 'live')
        return help + '\nShare a location pin to search nearby providers.'
      const id = randomUUID()
      save({ ...s, id })
      return message('DEMO • Fictional offers\n' + help, id, [
        ['sample', 'Grocery basket'],
        ['split', 'Split & save'],
        ['meal', 'Find rolls'],
      ])
    }
    function message(body, id, buttons) {
      if (!rich || body.length > 1000) return body
      return {
        body,
        buttons: buttons.map(([cmd, title]) => ({ id: id + ':' + cmd, title })),
      }
    }
    try {
      if (command === 'confirm') {
        if (!s.reviewed || mode !== 'demo')
          return 'No demo checkout to confirm. No order placed.'
        sessions.delete(from)
        return 'DEMO • Checkout simulation complete. No money collected and no order placed. Send a new list to compare again.'
      }
      if (/^\d+$/.test(input)) {
        if (!s.report || +input > 5)
          return 'Search again to get a current list.'
        const body = review(s.report, +input)
        if (mode !== 'demo') return body
        const id = randomUUID()
        save({ ...s, id, reviewed: true })
        return message(
          body +
            '\nCONFIRM simulates checkout. CART returns to offers. CANCEL clears.',
          id,
          [
            ['confirm', 'Simulate checkout'],
            ['cart', 'Back to offers'],
            ['cancel', 'Cancel'],
          ],
        )
      }
      if (command === 'edit') {
        if (!s.parts) return 'Send your list first.'
        return (
          s.parts.map((p, i) => i + 1 + '. ' + p).join('\n') +
          '\nType ADD milk, REMOVE 1 or CHANGE 1 to 2kg rice. Type CART to compare again.'
        )
      }
      if (mode === 'live' && !s.location)
        return 'Share your delivery location to search with configured providers, then resend your request.'
      if (/^(cart$|add |remove |change )/.test(command)) {
        if (!s.parts) return 'Send a new list first.'
        const parts = [...s.parts]
        if (command.startsWith('add ')) parts.push(input.slice(4))
        else if (command !== 'cart') {
          const match = input.match(/^(remove|change) (\d+)(?: to (.+))?$/i)
          if (
            !match ||
            !parts[match[2] - 1] ||
            (!match[3] && command.startsWith('change'))
          )
            return 'Type EDIT to see valid item numbers.'
          if (command.startsWith('remove')) parts.splice(match[2] - 1, 1)
          else parts[match[2] - 1] = match[3]
        }
        if (!parts.length) {
          sessions.delete(from)
          return 'Basket cleared.'
        }
        input =
          parts.join(', ') +
          (s.report.budget != null ? ' under ₹' + s.report.budget / 100 : '')
      } else if (command === 'sample')
        input = '1kg tomato, 2kg potato, 1L milk and 6 eggs'
      else if (command === 'split') input = '2kg rice, 1kg apple'
      else if (command === 'meal') input = '2 rolls rated 4+ under ₹200'
      const report = await compare(input, s.location, mode)
      report.results = report.results.slice(0, 5)
      const id = randomUUID()
      if (!report.basket && report.request.budget != null) {
        report.budget = Math.round(report.request.budget * 100)
        report.parts = [
          input
            .replace(
              /(?:under|within|budget|below|₹|rs\.?)\s*(?:₹|rs\.?)?\s*\d+(?:\.\d{1,2})?/i,
              '',
            )
            .trim(),
        ]
      }
      save({ id, report, parts: report.parts || [input], location: s.location })
      const buttons = report.results
        .slice(0, 2)
        .map((c, i) => [String(i + 1), 'Review ' + (i + 1)])
      buttons.push(['edit', 'Edit basket'])
      return message(
        summary(report) +
          (report.results.length
            ? '\nReply with a number within 5 minutes to review.'
            : '') +
          ' Type EDIT to change items.',
        id,
        buttons,
      )
    } catch (e) {
      return e instanceof InputError
        ? e.message
        : 'Search unavailable. Please try again later.'
    }
  }
}
export function outgoing(to, reply) {
  const base = { messaging_product: 'whatsapp', to }
  if (typeof reply === 'string')
    return { ...base, type: 'text', text: { body: reply } }
  return {
    ...base,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: reply.body },
      action: {
        buttons: reply.buttons.map((button) => ({
          type: 'reply',
          reply: button,
        })),
      },
    },
  }
}
