// contract-check.mjs — the surfaces dsh-zcontext CONSUMES on an official host,
// asserted against an installed app in one PASS/FAIL run. Every check below
// was learned the hard way on the 0.3.0 wave (ZCTX-030RC5): a check failing or
// warning names the exact adaptation step to redo, so nobody has to rediscover
// it by probing a blank panel.
//
//   FAIL  an adaptation is required before anything else is believed
//   WARN  a consumed surface changed shape — re-run verify-desktop and read the hint
//   INFO  a fact worth knowing (never affects the exit code)
//
// usage: node upgrade/contract-check.mjs [--app-dir <dir>] [--asar <path>] [--skip-patcher]
//   default app dir: %ZCTX_APP_DIR% or H:\AiAgent\DeepSeekHarness
//   exit 0 = no FAIL; exit 1 = at least one FAIL; exit 2 = nothing to check.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { openAsar, readText } from './asar-read.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const appDir = option('app-dir', process.env.ZCTX_APP_DIR ?? 'H:\\AiAgent\\DeepSeekHarness')
const asarPath = option('asar', `${appDir}\\resources\\app.asar`)
const rows = []
const record = (verdict, name, detail) => {
  rows.push({ verdict, name, detail })
  console.log(`[${verdict}] ${name} — ${detail}`)
}
const PKG = 'dsh/node_modules/@deepseek-ai'

// --- 1. Patch anchors: the five base-context files the patch set targets.
if (!args.includes('--skip-patcher')) {
  const patcher = fileURLToPath(new URL('../patcher/zctx-patch.mjs', import.meta.url))
  const run = spawnSync(process.execPath, [patcher, 'status'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const start = (run.stdout ?? '').indexOf('{')
  if (run.status !== 0 || start < 0) {
    record('FAIL', 'patch.status', `patcher status failed (exit ${run.status}): ${(run.stderr ?? run.stdout ?? '').trim().slice(0, 300)}`)
  } else {
    let status
    try {
      status = JSON.parse(run.stdout.slice(start))
    } catch (error) {
      status = undefined
    }
    if (status === undefined) {
      record('FAIL', 'patch.status', `patcher status printed no JSON: ${(run.stderr ?? '').trim().slice(0, 300)}`)
    } else {
      const files = status.files ?? []
      const good = (file) => file.state === 'official-unchanged' || file.state === 'patched-exact'
      if (files.length === 0) {
        record('FAIL', 'patch.anchors', `no anchor set for shell ${status.shellVersion} — run: node patcher/zctx-patch.mjs reanchor <app-dir>`)
      } else if (files.every(good)) {
        record('PASS', 'patch.anchors', `shell ${status.shellVersion}, anchor set ${status.anchorSetSource}: ${files.map((file) => file.state).join(', ')}`)
      } else {
        const drifted = files.filter((file) => !good(file)).map((file) => `${file.target.split('/').slice(-2)[0]}=${file.state}${file.anchorHit ? ` (${file.anchorHit})` : ''}`)
        record('FAIL', 'patch.anchors', `shell ${status.shellVersion} — drifted: ${drifted.join('; ')} — run: node patcher/zctx-patch.mjs reanchor <app-dir>`)
      }
    }
  }
}

// --- 2. Client + host surfaces, read straight from the archive.
const asar = openAsar(asarPath)
if (asar === null) {
  record('FAIL', 'app.asar', `${asarPath} not found`)
} else {
  try {
    const dshVersion = (() => {
      try {
        return JSON.parse(readText(asar, 'dsh/node_modules/@deepseek-ai/dsh/package.json') ?? '{}').version
      } catch {
        return undefined
      }
    })()
    console.log(`[app] ${asarPath}${dshVersion === undefined ? '' : ` (dsh ${dshVersion})`}`)

    // React reaches client plugins through the shared module table (guide: react-19-client-runtime).
    const react = readText(asar, `${PKG}/dsh-client-ui-react/lib/client.js`)
    if (react === undefined) record('FAIL', 'client.react', 'dsh-client-ui-react is absent — the client bundle has no React source')
    else if (!/"react"\s*:/.test(react)) record('WARN', 'client.react', 'dsh-client-ui-react no longer provides "react" — re-check require(\'react\') in the webview')
    else record('PASS', 'client.react', 'shared module table provides react')

    // The host's slot error boundary is how a crashed entry becomes visible (verify-desktop keys on it).
    const renderer = readText(asar, `${PKG}/dsh-client-ui-renderer/lib/client.js`)
    if (renderer === undefined) record('WARN', 'client.slot-error-marker', 'dsh-client-ui-renderer not found')
    else if (!renderer.includes('data-slot-error')) record('WARN', 'client.slot-error-marker', 'SlotErrorBoundary placeholder renamed — verify-desktop can no longer name a crashed slot entry')
    else record('PASS', 'client.slot-error-marker', 'SlotErrorBoundary placeholder (data-slot-error) present')

    // The main slot is selected by entry key (the left-menu panel id).
    const layout = readText(asar, `${PKG}/dsh-client-ui-layout/lib/client.js`)
    if (layout === undefined) record('WARN', 'client.main-slot-key', 'dsh-client-ui-layout not found')
    else if (!layout.includes('entryKey')) record('WARN', 'client.main-slot-key', 'main slot no longer selected by entryKey — the sidebar.panel / main pairing needs re-adaptation')
    else record('PASS', 'client.main-slot-key', 'main slot selected by entry key')

    // The desktop shell strips origin/host before forwarding to the Host — the reason writes accept
    // an absent Origin from the loopback socket (src/ui/auth.ts authorizeWrite).
    const shell = readText(asar, 'lib/main.js') ?? ''
    const forwarderAt = shell.indexOf('forwardWebRequest')
    const forwarderBody = forwarderAt < 0 ? '' : shell.slice(forwarderAt, forwarderAt + 1400)
    if (forwarderAt < 0) record('WARN', 'shell.forwarder', 'forwardWebRequest not found in lib/main.js — re-verify the panel save with verify-desktop')
    else if (!/"origin"/.test(forwarderBody.slice(forwarderBody.indexOf('for (const name of')))) {
      record('WARN', 'shell.forwarder', 'the shell no longer strips "origin" before the Host — a panel save may need a desktop-origin arm again')
    } else record('PASS', 'shell.forwarder', 'shell validates and strips origin/host before the Host — the origin-less write rule stays valid')

    // Built-in chat preset: an allow list on the native tool registry excludes plugin tools.
    const chat = readText(asar, `${PKG}/dsh-web-app/presets/chat.patch.yml`)
    if (chat !== undefined) {
      const native = chat.indexOf('tool-registry-native')
      const allow = native < 0 ? undefined : /allow:\s*\[([^\]]*)\]/.exec(chat.slice(native, native + 400))?.[1]?.replace(/\s+/g, ' ').trim()
      record('INFO', 'preset.chat-tools', allow === undefined ? 'chat preset has no tool allow list' : `chat preset allows only: ${allow} — plugin tools answer UNKNOWN_TOOL in chat sessions; use standard sessions`)
    }
    const standard = readText(asar, `${PKG}/dsh-web-app/presets/standard.patch.yml`)
    if (standard !== undefined) {
      const basic = standard.includes('dsh-compaction-basic')
      const pruner = standard.includes('dsh-compaction-tool-result-pruner')
      record('INFO', 'preset.standard-compaction', `official compaction in standard sessions: basic=${basic}, tool-result-pruner=${pruner}`)
    }
  } finally {
    asar.close()
  }
}

const failed = rows.filter((row) => row.verdict === 'FAIL')
const warned = rows.filter((row) => row.verdict === 'WARN')
console.log(`\ncontract-check: ${rows.length} check(s) — ${failed.length} FAIL, ${warned.length} WARN${failed.length === 0 ? '' : ` — FAILED: ${failed.map((row) => row.name).join(', ')}`}`)
process.exit(rows.length === 0 ? 2 : failed.length === 0 ? 0 : 1)
