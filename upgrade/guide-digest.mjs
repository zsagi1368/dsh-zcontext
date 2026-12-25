// guide-digest.mjs — step 0 of an official-upgrade adaptation. Lists the
// upgrade guides the app SHIPS between two versions, one line each: version,
// topic, and the guide's own one-sentence description. The official guides are
// the authoritative and by far cheapest statement of what a host version
// changed: on the 0.3.0 wave the three guides that mattered
// (react-19-client-runtime, client-packages-dynamic-plugins, chat-tools) sat
// among about a hundred, and each one answers a question that cost hours of
// probing when it was not read first.
//
// usage: node upgrade/guide-digest.mjs <app.asar> <fromVersion> [--grep <regex>] [--lang zh|en]
//   e.g. node upgrade/guide-digest.mjs "H:/AiAgent/DeepSeekHarness/resources/app.asar" 0.2.2 --grep client|tool|react
//   Lists guides NEWER than <fromVersion>. Exit 0 when at least one is listed.
import { openAsar, readText } from './asar-read.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const positional = args.filter((arg, index) => !arg.startsWith('--') && !(args[index - 1] ?? '').startsWith('--'))
const [archive, fromVersion] = positional
if (!archive || !fromVersion) {
  console.error('usage: node upgrade/guide-digest.mjs <app.asar> <fromVersion> [--grep <regex>] [--lang zh|en]')
  process.exit(2)
}
const lang = option('lang', 'zh')
const grep = option('grep', undefined)

/** Semver-ish compare with prerelease order (alpha < beta < rc < release). */
export function compareVersions(a, b) {
  const parse = (version) => {
    const [core, pre] = version.replace(/^v/, '').split('-')
    return { core: core.split('.').map(Number), pre: pre === undefined ? [] : pre.split('.') }
  }
  const left = parse(a)
  const right = parse(b)
  for (let i = 0; i < 3; i++) {
    if (left.core[i] !== right.core[i]) return Math.sign(left.core[i] - right.core[i])
  }
  if (left.pre.length === 0 || right.pre.length === 0) return Math.sign(right.pre.length - left.pre.length)
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i++) {
    const x = left.pre[i]
    const y = right.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const nx = /^\d+$/.test(x)
    const ny = /^\d+$/.test(y)
    if (nx && ny) {
      if (Number(x) !== Number(y)) return Math.sign(Number(x) - Number(y))
    } else if (nx !== ny) {
      return nx ? -1 : 1
    } else if (x !== y) {
      return x < y ? -1 : 1
    }
  }
  return 0
}

const ROOT = 'dsh/node_modules/@deepseek-ai/dsh/docs/upgrade-guide'
const asar = openAsar(archive)
if (asar === null) {
  console.error(`[FAIL] archive — ${archive} not found`)
  process.exit(1)
}
const rows = []
for (const path of asar.list(ROOT)) {
  const match = /^v([^/]+)\/([^/]+)\/guide\.([a-z]+)\.md$/.exec(path.slice(ROOT.length + 1))
  if (match === null || match[3] !== lang || compareVersions(match[1], fromVersion) <= 0) continue
  const text = readText(asar, path) ?? ''
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  const description = /^description:\s*(.*)$/m.exec(frontMatter)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? '(no description)'
  rows.push({ version: match[1], topic: match[2], description })
}
asar.close()

const shown = grep === undefined ? rows : rows.filter((row) => new RegExp(grep, 'i').test(`${row.topic} ${row.description}`))
for (const row of shown) console.log(`v${row.version}\t${row.topic}\t${row.description}`)
console.log(`\nguide-digest: ${shown.length} guide(s) newer than ${fromVersion}${grep === undefined ? '' : ` matching /${grep}/i`}${shown.length === rows.length ? '' : ` (${rows.length} total)`}`)
process.exit(rows.length === 0 ? 1 : 0)
