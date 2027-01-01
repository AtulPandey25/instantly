import { webhook } from './webhook.js'
const env = process.env
for (const key of [
  'WA_APP_SECRET',
  'WA_VERIFY_TOKEN',
  'WA_PHONE_ID',
  'WA_ACCESS_TOKEN',
  'WA_GRAPH_VERSION',
])
  if (!env[key]) throw Error('Missing ' + key)
if (!/^v\d+\.\d+$/.test(env.WA_GRAPH_VERSION) || !/^\d+$/.test(env.WA_PHONE_ID))
  throw Error('Invalid Graph settings')
const url =
  'https://graph.facebook.com/' +
  env.WA_GRAPH_VERSION +
  '/' +
  env.WA_PHONE_ID +
  '/messages'
webhook(env, async (to, body) => {
  const response = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(7000),
    redirect: 'error',
    headers: {
      authorization: 'Bearer ' + env.WA_ACCESS_TOKEN,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    }),
  })
  if (!response.ok) throw Error('Delivery failed')
}).listen(Number(env.PORT || 3000), '127.0.0.1', () =>
  console.log('WhatsApp webhook listening on loopback'),
)
