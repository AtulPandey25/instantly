import { createInterface } from 'node:readline'
import { chat } from './chat.js'
const answer = chat('demo')
const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
})
console.log(
  'Instantly • demo only. Type hi for help or try 2kg rice, 1kg apple. Type exit to quit.',
)
terminal.prompt()
for await (const body of terminal) {
  if (body.trim().toLowerCase() === 'exit') break
  console.log(await answer({ from: 'demo', text: { body } }))
  terminal.prompt()
}
