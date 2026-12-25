// verify-desktop.mjs — real-machine acceptance probe for dsh-zcontext on the
// official desktop app (ZCTX-030RC5). 0.3.0 hosts sign every HTTP request
// (launch token), so an external curl can no longer read the plugin routes;
// this probe drives the app's own webview through the DevTools protocol
// (the app is launched with --remote-debugging-port) and asks the page to
// fetch `dsh-app://app/zctx-ui/api/*` from inside.
//
// usage: node upgrade/verify-desktop.mjs [--app-dir <dir>] [--port 9333]
//        [--shot <out.png>] [--close]
//   exit 0 = every check PASS; exit 1 = at least one FAIL.
//   --close terminates the app afterwards (default: leaves it running).
import { spawn, execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] !== undefined && !args[index + 1].startsWith('--') ? args[index + 1] : fallback
}
const appDir = option('app-dir', 'H:\\AiAgent\\DeepSeekHarness')
const port = Number(option('port', '9333'))
const shot = option('shot', undefined)
const shouldClose = args.includes('--close')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const results = []
const record = (ok, name, detail) => {
  results.push({ ok, name, detail })
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name} — ${detail}`)
}
const info = (name, detail) => console.log(`[INFO] ${name} — ${detail}`)

// 1. Launch when not running, then wait for the page target.
let targets = []
try {
  targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
} catch {
  spawn(join(appDir, 'DeepSeek Harness.exe'), [`--remote-debugging-port=${port}`], { detached: true, stdio: 'ignore' }).unref()
}
let page
for (let attempt = 0; attempt < 40 && page === undefined; attempt++) {
  await sleep(1500)
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    page = targets.find((target) => target.type === 'page' && String(target.url).startsWith('dsh-app://app'))
  } catch {
    /* devtools endpoint not up yet */
  }
}
if (page === undefined) {
  console.error(`[FAIL] devtools — no dsh-app page target on 127.0.0.1:${port}`)
  process.exit(1)
}

const ws = new WebSocket(page.webSocketDebuggerUrl)
const pending = new Map()
let nextId = 1
const consoleLines = []
ws.addEventListener('message', (event) => {
  const message = JSON.parse(String(event.data))
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
    return
  }
  const text = (message.params?.args ?? []).map((argument) => argument.value ?? argument.description ?? '').join(' ')
  if (message.method === 'Runtime.consoleAPICalled') consoleLines.push(`[console.${message.params.type}] ${text}`)
  if (message.method === 'Runtime.exceptionThrown') {
    consoleLines.push(`[exception] ${message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? ''}`)
  }
})
const call = (method, params = {}) =>
  new Promise((resolve) => {
    const id = nextId++
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
const evaluate = async (expression) => {
  const reply = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (reply.result?.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails).slice(0, 600))
  return reply.result?.result?.value
}
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', () => reject(new Error('devtools websocket error')), { once: true })
})

// 2. Fresh boot of the client bundles, collecting console + exceptions.
//    Third-party client bundles register after the boot graph, and that moment
//    moves with the machine's load (observed 9 s → 16 s on the same build), so
//    the left-menu entry is POLLED for — never judged after a fixed sleep.
await call('Runtime.enable')
await call('Page.reload')

// An entry button carries its icon glyph in textContent once the icon renders
// (observed "◎zcontext" on the real device), so a button is matched by ITS OWN
// trimmed text or by a child span whose trimmed text is exactly the label.
const buttonWithLabel = (text) =>
  `[...document.querySelectorAll('a,button')].filter((e) => { const own = e.textContent.trim(); return own === ${JSON.stringify(text)} || [...e.querySelectorAll('span')].some((s) => s.textContent.trim() === ${JSON.stringify(text)}) })`
// Built per label on the Node side: nesting this code inside another template
// literal would freeze `${text}` as a literal comparison (a bug that made every
// click a silent no-op).
const clickExpression = (label) =>
  `(() => { const els = ${buttonWithLabel(label)}; if (els.length === 0) return 'not-found'; els[0].click(); return 'clicked' })()`
const bodyText = () => evaluate(`document.body.innerText || ''`)
const entryCount = () => evaluate(`(${buttonWithLabel('zcontext')}).length`)

// 3. Left-menu entry + panel render. The console is judged AFTER the panel has
//    been opened: the host's SlotErrorBoundary logs "slot entry crashed" only
//    on the FIRST crash of a page life and then stays failed silently, so a
//    judgement taken before the click cannot see a blank panel.
let entry = 0
let entryAfterMs = 0
for (let attempt = 0; attempt < 40 && entry === 0; attempt++) {
  await sleep(1000)
  entry = await entryCount()
  entryAfterMs = (attempt + 1) * 1000
}
const home = await bodyText()
record(entry > 0, 'client.leftMenuEntry', entry > 0 ? `"zcontext" entry present in the sidebar ${entryAfterMs} ms after reload` : '"zcontext" entry MISSING 40 s after reload')
const panelChars = () =>
  evaluate(`(() => { const root = document.querySelector('.zctx-panel'); return root ? (root.innerText || '').length : -1 })()`)
const slotCrashed = () => evaluate(`(() => document.querySelector('[data-slot-error="main"]') !== null)()`)
// Open the panel. A click landing right after the entry appears can arrive
// before the layout service accepts navigation (observed on the real device:
// no navigation, no error), so it is click → wait → re-check, not one shot.
let chars = -1
let clicks = 0
for (let attempt = 0; attempt < 10 && chars <= 0; attempt++) {
  clicks++
  await evaluate(clickExpression('zcontext'))
  for (let wait = 0; wait < 3 && chars <= 0; wait++) {
    await sleep(800)
    chars = await panelChars()
  }
  if (chars <= 0 && (await slotCrashed())) break
}
const slotError = chars > 0
  ? ''
  : await evaluate(`(() => { const el = document.querySelector('[data-slot-error="main"]'); return el ? ' — the main slot entry crashed (host SlotErrorBoundary placeholder)' : '' })()`)
record(
  chars > 150,
  'client.panelRenders',
  chars > 0 ? `panel root .zctx-panel renders ${chars} chars after ${clicks} click(s)` : `panel root .zctx-panel MISSING after ${clicks} click(s)${slotError} (body ${home.length} chars)`,
)
const panel = await bodyText()
info('client.localeSample', JSON.stringify(panel.slice(panel.indexOf('zcontext'), panel.indexOf('zcontext') + 80)))

const crash = consoleLines.filter((line) => /slot (entry|factory occurrence) crashed|ZctxIcon|createSummaryCard|without registering dsh-zcontext/i.test(line))
record(crash.length === 0, 'client.console', crash.length === 0 ? `no zcontext client crash in ${consoleLines.length} console lines` : crash[0].slice(0, 400))
if (shot !== undefined) {
  const captured = await call('Page.captureScreenshot', { format: 'png' })
  if (typeof captured.result?.data === 'string') {
    writeFileSync(shot, Buffer.from(captured.result.data, 'base64'))
    info('screenshot (panel)', shot)
  }
}

// 5. Host routes, from inside the authenticated webview.
const snapshot = await evaluate(`fetch('dsh-app://app/zctx-ui/api/snapshot', { cache: 'no-store' }).then(async (r) => ({ status: r.status, body: await r.text() }))`)
record(snapshot.status === 200, 'host.snapshot', `HTTP ${snapshot.status}`)
const parsed = snapshot.status === 200 ? JSON.parse(snapshot.body) : {}
info('host.faceHealth', `${parsed.faceHealth?.state} — ${(parsed.faceHealth?.evidence ?? []).map((signal) => `${signal.signal}:${signal.ok ? 'ok' : 'FAIL'} (${signal.detail})`).join(' | ')}`)
info('host.patchFace', JSON.stringify(parsed.patchFace ?? '(field absent — build older than ZCTX-AUTOUI)'))
info('host.locale', String(parsed.locale))
record(parsed.faceHealth?.state === 'active', 'host.faceActive', `faceHealth.state=${parsed.faceHealth?.state}`)
const config = await evaluate(`fetch('dsh-app://app/zctx-ui/api/config', { cache: 'no-store' }).then((r) => r.text())`)
let configJson = {}
try {
  configJson = JSON.parse(config)
} catch {
  /* reported below */
}
info('host.config', `preflightMode=${configJson.faceSwitches?.preflightMode} writable=${configJson.writable}`)
if (configJson.fields !== undefined && !args.includes('--no-write')) {
  const write = await evaluate(`fetch('dsh-app://app/zctx-ui/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: ${JSON.stringify(JSON.stringify({ fields: configJson.fields, faceSwitches: configJson.faceSwitches }))} }).then(async (r) => ({ status: r.status, body: (await r.text()).slice(0, 200) }))`)
  record(write.status === 200, 'host.configWrite', `no-op save from the panel origin → HTTP ${write.status}${write.status === 200 ? '' : ` — ${write.body}`}`)
}

// 6. Pre-seeded speech assets are recognized (no model download needed). The
//    plugin list renders asynchronously: open it, then retry the entry click.
const voiceReady = () => evaluate(`(/本地资源已准备|Local (resources|assets) (are )?ready/i.test(document.body.innerText || ''))`)
let voice = false
for (let attempt = 0; attempt < 6 && !voice; attempt++) {
  if (attempt === 0) await evaluate(clickExpression('插件'))
  await sleep(1500)
  await evaluate(`(() => { const els = [...document.querySelectorAll('a,button,div,span,h3,h2')].filter((e) => e.textContent.trim() === '语音输入'); if (els.length) els[els.length - 1].click(); return els.length })()`)
  for (let wait = 0; wait < 4 && !voice; wait++) {
    await sleep(1000)
    voice = await voiceReady()
  }
}
record(voice, 'speech.assetsReady', voice ? '语音输入页显示“本地资源已准备”' : 'readiness text not found (page text may have changed)')

if (shot !== undefined) {
  const speechShot = `${shot.replace(/\.png$/i, '')}-speech.png`
  const captured = await call('Page.captureScreenshot', { format: 'png' })
  if (typeof captured.result?.data === 'string') {
    writeFileSync(speechShot, Buffer.from(captured.result.data, 'base64'))
    info('screenshot (speech page)', speechShot)
  }
}
ws.close()

const failed = results.filter((result) => !result.ok)
console.log(`\nverify-desktop: ${results.length - failed.length}/${results.length} PASS${failed.length === 0 ? '' : ` — FAILED: ${failed.map((result) => result.name).join(', ')}`}`)
if (shouldClose) execFileSync('taskkill', ['/F', '/T', '/IM', 'DeepSeek Harness.exe'], { stdio: 'ignore' })
process.exit(failed.length === 0 ? 0 : 1)
