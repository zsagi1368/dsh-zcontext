// face-on-build.mjs — run the patch text face on REAL build bytes for one
// shell version. The patcher's own gates run on fixtures in the unit suite;
// this probe takes an actual app (an installed/copy `app.asar`, or an
// extracted tree) and patches every target in memory with the anchor set the
// patcher would select — each target must come out patched and face-approved.
// It is the check that closes "the face gate was never run on a real <version>
// build" (review ZCTX-030RC5 S9).
//
// usage: node upgrade/face-on-build.mjs --asar <path/to/app.asar>
//        node upgrade/face-on-build.mjs --tree <dir>      (holds @deepseek-ai/<pkg>/lib/index.js
//                                                           or dsh/node_modules/@deepseek-ai/<pkg>/…)
//   exit 0 = every target PASS; exit 1 = at least one FAIL; exit 2 = bad arguments.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { openAsar, readText } from './asar-read.mjs'
import { fileStateOf, normalizeEntry, patchFile, resolveAnchorEntry } from '../patcher/zctx-patch.mjs'

const args = process.argv.slice(2)
const option = (name) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : undefined
}
const asarPath = option('asar')
const tree = option('tree')
if ((asarPath === undefined) === (tree === undefined)) {
  console.error('usage: node upgrade/face-on-build.mjs (--asar <app.asar> | --tree <dir>)')
  process.exit(2)
}

/** Reads the asar (packed + unpacked) or walks down to the packages in a tree. */
const source = asarPath !== undefined
  ? (() => {
      if (!existsSync(asarPath)) {
        console.error(`[FAIL] source — ${asarPath} not found`)
        process.exit(1)
      }
      const asar = openAsar(asarPath)
      return { read: (path) => readText(asar, path), label: asarPath, close: () => asar.close() }
    })()
  : (() => {
      if (!existsSync(tree)) {
        console.error(`[FAIL] source — ${tree} not found`)
        process.exit(1)
      }
      const prefix = ['dsh/node_modules', 'node_modules', ''].find((candidate) => existsSync(join(tree, candidate, '@deepseek-ai/dsh/package.json')))
      if (prefix === undefined) {
        console.error(`[FAIL] source — ${tree} holds no @deepseek-ai/dsh/package.json`)
        process.exit(1)
      }
      return {
        read: (path) => {
          // Entries are "<prefix>/<rest>": map an asar entry onto the tree.
          const rest = path.replace(/^dsh\/node_modules\//, '')
          const local = join(tree, prefix, rest.replace(/^@deepseek-ai\//, '@deepseek-ai/'))
          return existsSync(local) ? readFileSync(local, 'utf8') : undefined
        },
        label: `${tree} (${prefix || '.'})`,
        close: () => undefined,
      }
    })()

const DSH_PACKAGE = 'dsh/node_modules/@deepseek-ai/dsh/package.json'
const version = (() => {
  try {
    return JSON.parse(source.read(DSH_PACKAGE) ?? '{}').version
  } catch {
    return undefined
  }
})()
const rows = []
const record = (verdict, name, detail) => {
  rows.push({ verdict, name })
  console.log(`[${verdict}] ${name} — ${detail}`)
}
if (typeof version !== 'string') {
  record('FAIL', 'shell.version', `${source.label}: @deepseek-ai/dsh/package.json unreadable`)
} else {
  const resolved = resolveAnchorEntry(version)
  if (resolved.entry === undefined) {
    record('FAIL', 'patch.anchors', `shell ${version}: no anchor set (${resolved.source}${resolved.reason ? ` — ${resolved.reason}` : ''})`)
  } else {
    for (const file of normalizeEntry(resolved.entry)) {
      const name = file.targetPath.split('/').slice(-3)[0]
      const text = source.read(file.targetPath)
      if (text === undefined) {
        record('FAIL', name, 'target file not found')
        continue
      }
      const sha = createHash('sha256').update(text).digest('hex')
      const state = fileStateOf(text, file).state
      if (state === 'drifted') {
        record('FAIL', name, `shell ${version}, anchor set ${resolved.source}: bytes ${sha.slice(0, 12)} match neither the pristine hash nor a patched build`)
        continue
      }
      if (state === 'patched-exact') {
        record('PASS', name, `already patched (patched-exact), bytes ${sha.slice(0, 12)}`)
        continue
      }
      const patched = patchFile(text, file)
      if (patched.ok) {
        record('PASS', name, `pristine ${sha.slice(0, 12)} → patched, patch text face passed (collector: ${patched.collector})`)
      } else {
        record('FAIL', name, `pristine ${sha.slice(0, 12)}: patch refused — ${patched.ok === false && patched.reason}`)
      }
    }
    console.log(`[app] ${source.label} — dsh ${version}, anchor set ${resolved.source}`)
  }
}
source.close()
const failed = rows.filter((row) => row.verdict === 'FAIL')
console.log(`\nface-on-build: ${rows.length} target(s) — ${failed.length} FAIL${failed.length === 0 ? '' : ` — FAILED: ${failed.map((row) => row.name).join(', ')}`}`)
process.exit(failed.length === 0 ? 0 : 1)
