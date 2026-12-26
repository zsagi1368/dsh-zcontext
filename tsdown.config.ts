import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'tsdown'

/**
 * Build 1/2 (main): the plugin entry into `lib/` as ESM with declarations and
 * sourcemaps. The artifact is committed (Z3: git installs never run builds, so
 * the pinned tree must already contain `lib/`). Host packages are never
 * bundled (the host supplies real implementations at runtime).
 *
 * Build 2/2 (client): the browser fiber into `dist/client.cjs` as a classic
 * script consumed by the global module loader. The loader calls
 * `factory(require)` with ONE argument and takes the RETURN VALUE as exports;
 * the banner builds its own `module`/`exports` scaffold (Z1: the legacy
 * `factory(require, module, exports)` three-arg form crashes boot because the
 * loader never passes those params). The banner id MUST equal the package name
 * `dsh-zcontext` — the boot-graph row id (handshake, AutoPilot TC-B3-33E).
 */
const CLIENT_LOADER_ID = 'dsh-zcontext' // === package.json name (loader handshake)

/**
 * The sync marker covers the client sources the bundle is built from: the
 * entry AND every local module it imports (today `src/ui/i18n.ts`) — hashing
 * the entry alone let an i18n change ship a stale bundle (review
 * ZCTX-030RC5 N2). Line endings are normalized so a CRLF checkout and an LF
 * checkout of the same commit agree. Exported for the test that recomputes it.
 */
export const CLIENT_SOURCE = 'src/client/index.ts'
const CLIENT_ROOT = fileURLToPath(new URL('.', import.meta.url))
const LOCAL_IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"](\.{1,2}\/[^'"]+)['"]/g

/** The entry followed by its local import closure, as repo-relative POSIX paths. */
export function clientSourceClosure(entry: string = CLIENT_SOURCE, seen: Set<string> = new Set()): string[] {
  if (seen.has(entry)) return []
  seen.add(entry)
  const here = new URL(entry, import.meta.url)
  const files = [entry]
  for (const [, specifier] of readFileSync(here, 'utf8').matchAll(LOCAL_IMPORT)) {
    const resolved = [specifier, `${specifier}.ts`, `${specifier}.tsx`, `${specifier}/index.ts`].find((candidate) => existsSync(new URL(candidate, here)))
    if (resolved === undefined) throw new Error(`client source import does not resolve: ${specifier} (imported by ${entry})`)
    files.push(...clientSourceClosure(path.relative(CLIENT_ROOT, fileURLToPath(new URL(resolved, here))).split(path.sep).join('/'), seen))
  }
  return files
}

/** SHA-256 over every file of the closure (path + normalized content), and the file list. */
export function clientSourceDigest(): { sha256: string; files: string[] } {
  const files = clientSourceClosure().sort()
  const hash = createHash('sha256')
  for (const file of files) hash.update(`${file}\n${readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n')}\n`)
  return { sha256: hash.digest('hex'), files }
}
const clientSource = clientSourceDigest()

export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: 'esm',
    outDir: 'lib',
    dts: true,
    sourcemap: true,
    clean: true,
    // tsdown defaults to `fixedExtension` on the node platform, which emits
    // `.mjs`; this package declares `type: module`, so emit plain `.js`/`.d.ts`
    // to match the frozen `main`/`types` contract (lib/index.js(.d.ts)).
    fixedExtension: false,
    deps: {
      neverBundle: [/^@deepseek-ai\//],
    },
  },
  {
    entry: { client: 'src/client/index.ts' },
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    outDir: 'dist',
    minify: false,
    sourcemap: false,
    dts: false,
    deps: {
      neverBundle: [/^@deepseek-ai\//, /^react($|\/)/, /^react-dom($|\/)/],
    },
    // Single-arg factory contract (Z1) + self-built module scaffold. The
    // package name id is a literal kept in lockstep with package.json (name)
    // and asserted by scripts/assert-client-banner-handshake.mjs.
    // The two comment lines are the source↔bundle sync marker (review
    // ZCTX-030RC5 S5/N2): tests/client-react-shape.spec.ts recomputes the
    // digest with the same function, so a change to any client source file
    // without `pnpm build` fails a test instead of shipping a stale bundle.
    banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(CLIENT_LOADER_ID)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;\n// zctx-client-source-sha256: ${clientSource.sha256}\n// zctx-client-source-files: ${clientSource.files.join(' ')}\n`,
    // ZCTX-UI B6 P0: close THREE scopes — the arrow-function body `}`, the
    // load() argument object `}`, then `);` for the call. The previous footer
    // had only ONE `}` so the factory body stayed open → `node --check` failed
    // with "Unexpected token ')'" → the script never registered its factory →
    // loader reported "loaded without registering dsh-zcontext". AutoPilot's
    // working footer is `return module.exports; } });` (two braces); match it.
    footer: `return module.exports; } });`,
  },
])
