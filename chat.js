import { format, InputError } from './compare.js'
import { search, select } from './search.js'

export function chat(mode = 'demo') {
  const sessions = new Map()
  const cleanup = setInterval(() => {
    for (const [id, s] of sessions)
      if (s.until <= Date.now()) sessions.delete(id)
  }, 60000)
  cleanup.unref()
  return async function answer({ from, text, location }) {
    const input = text?.body?.trim()
    const session = sessions.get(from)
    const s = session?.until > Date.now() ? session : {}
    const save = (state) =>
      sessions.set(from, { ...state, until: Date.now() + 300000 })
    if (input?.toLowerCase() === 'clear') {
      sessions.delete(from)
      return 'Session cleared.'
    }
    if (location && mode === 'live') {
      const { latitude, longitude } = location
      save({ location: { latitude, longitude } })
      return 'Location set. Send an item and quantity. Send CLEAR to forget this location.'
    }
    if (!input || input.toLowerCase() === 'help')
      return 'Try tomato 750g or 2 rolls rated 4+ under ₹200. Use food before a dish name. Send CLEAR to reset.'
    try {
      if (/^\d+$/.test(input)) {
        if (!s.report || +input > 5)
          return 'Search again to get a current list.'
        return select(s.report, +input)
      }
      save({ location: s.location })
      if (mode === 'live' && !s.location)
        return 'Share your delivery location to search with configured providers, then resend your request.'
      const report = await search(input, s.location, mode)
      report.results = report.results.slice(0, 5)
      save({ location: s.location, report })
      return (
        format(report) +
        (report.results.length
          ? '\nReply with a number within 5 minutes to review.'
          : '')
      )
    } catch (e) {
      return e instanceof InputError
        ? e.message
        : 'Search unavailable. Please try again later.'
    }
  }
}
