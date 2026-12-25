// console-capture.mjs — what the desktop webview really says during a FRESH
// load. The host swallows a crashed slot entry silently: its SlotErrorBoundary
// logs "slot entry crashed in '<slot>'" once, on the first crash of a page
// life, and then renders an empty placeholder — nothing reaches the console on
// later clicks. So a blank panel is diagnosable only by arming the DevTools
// protocol BEFORE a reload. On the 0.3.0 wave this probe produced all three
// real exceptions ("e is not a function", "fetchText is not a function", the
// sidebar entry crash) after fixed-sleep checks had reported PASS three times.
//
// Loopback-only client by design: it talks to 127.0.0.1:<port>, a debugging
// port the operator opened on purpose, and nothing else.
//
// usage: node upgrade/console-capture.mjs [--port 9333] [--prefix dsh-app://app] [--ms 12000] [--filter <regex>] [--all]
//   Prints every console/exception line matching --filter (default: plugin + crash patterns).
//   --all prints everything. Exit 0 always — this is a reading aid, not a gate.
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9333')
const prefix = option('prefix', 'dsh-app://app')
const ms = Number(option('ms', '12000'))
const filter = option('filter', 'zctx|crashed|slot entry|slot factory|TypeError|ReferenceError|SyntaxError')

let targets
try {
  targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
} catch {
  console.error(`[FAIL] devtools — nothing listens on 127.0.0.1:${port} (launch the app with --remote-debugging-port=${port}, or run verify-desktop first)`)
  process.exit(1)
}
const target = targets.find((entry) => entry.type === 'page' && String(entry.url).startsWith(prefix))
if (target === undefined) {
  console.error(`[FAIL] devtools — no page target starting with ${prefix}`)
  process.exit(1)
}

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', () => reject(new Error('devtools websocket error')), { once: true })
})
let nextId = 1
const pending = new Map()
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = nextId++
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
const lines = []
ws.addEventListener('message', (event) => {
  const message = JSON.parse(String(event.data))
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
    return
  }
  const params = message.params ?? {}
  if (message.method === 'Runtime.consoleAPICalled') {
    const text = (params.args ?? []).map((argument) => argument.value ?? argument.description ?? '').join(' ')
    lines.push(`[console.${params.type}] ${text}`)
  } else if (message.method === 'Runtime.exceptionThrown') {
    lines.push(`[exception] ${params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? ''}`)
  } else if (message.method === 'Log.entryAdded') {
    lines.push(`[log.${params.entry.level}] ${params.entry.text}${params.entry.url ? ` — ${String(params.entry.url).slice(0, 120)}` : ''}`)
  }
})
await send('Runtime.enable')
await send('Log.enable')
await send('Page.enable')
await send('Page.reload')
await new Promise((resolve) => setTimeout(resolve, ms))
ws.close()

const match = new RegExp(filter, 'i')
const shown = args.includes('--all') ? lines : lines.filter((line) => match.test(line))
for (const line of shown.slice(0, 60)) console.log(line.slice(0, 600))
console.log(`\nconsole-capture: ${lines.length} line(s) in ${ms} ms, ${shown.length} shown`)
