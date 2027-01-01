import { createInterface } from 'node:readline'
import { chat } from './chat.js'
const answer = chat('demo')
const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
})
console.log(
  'Instantly • demo only. Try tomato 750g or 2 rolls rated 4+ under ₹200. Type exit to quit.',
)
terminal.prompt()
for await (const body of terminal) {
  if (body.trim().toLowerCase() === 'exit') break
  console.log(await answer({ from: 'demo', text: { body } }))
  terminal.prompt()
}
