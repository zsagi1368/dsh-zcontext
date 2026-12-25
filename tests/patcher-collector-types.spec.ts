/**
 * ZCTX-030RC5 (review N1) — the exact binding collector reads the TypeScript
 * AST by property name, and the patcher is plain JavaScript: a guard on a name
 * the node does not have (`moduleSource` for `moduleSpecifier`) shipped green
 * through a suite that exercised only the line heuristic. This file
 * type-checks the collector AS WRITTEN in `patcher/zctx-patch.mjs` against the
 * pinned compiler: a property the AST type lacks is a test failure, never a
 * silent phantom binding.
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ts = createRequire(import.meta.url)('typescript') as typeof import('typescript')

const COLLECTOR_START = 'function loadExactCollector() {'
const LOADER = "createRequire(import.meta.url)('typescript')"
// The compiler is loaded at runtime; for the check it is typed as the module.
const TYPED_LOADER = "/** @type {typeof import('typescript')} */ (loadTypeScript())"

/** Diagnostics of the collector as written, with one optional textual substitution applied first. */
function collectorDiagnostics(substitute?: { from: string; to: string }): { checked: boolean; diagnostics: string[] } {
  const root = fileURLToPath(new URL('..', import.meta.url))
  // Line endings are normalized BEFORE slicing: on a CRLF checkout the end
  // marker would not match, nothing would be sliced and the check would pass
  // over an empty file.
  const source = readFileSync(path.join(root, 'patcher', 'zctx-patch.mjs'), 'utf8').replace(/\r\n/g, '\n')
  const start = source.indexOf(COLLECTOR_START)
  const end = source.indexOf('\n}\n', start)
  if (start < 0 || end < 0) throw new Error(`collector not found in patcher/zctx-patch.mjs (start ${start}, end ${end})`)
  const collector = source.slice(start, end + 3)
  if (!collector.includes(LOADER)) throw new Error('the collector no longer loads the compiler through createRequire — update this check')
  const typed = substitute === undefined ? collector : collector.replace(substitute.from, substitute.to)
  const virtualName = path.join(root, 'patcher', '__collector_typecheck__.js')
  const virtual = `function loadTypeScript() { return undefined }\n${typed.replace(LOADER, TYPED_LOADER)}`
  const options: import('typescript').CompilerOptions = {
    noEmit: true,
    allowJs: true,
    checkJs: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: false,
    skipLibCheck: true,
    types: [],
  }
  const host = ts.createCompilerHost(options)
  const isVirtual = (fileName: string): boolean => path.resolve(fileName) === path.resolve(virtualName)
  const readSourceFile = host.getSourceFile.bind(host)
  const fileExists = host.fileExists.bind(host)
  host.getSourceFile = (fileName, languageVersionOrOptions, ...rest) =>
    isVirtual(fileName)
      ? ts.createSourceFile(fileName, virtual, languageVersionOrOptions, true)
      : readSourceFile(fileName, languageVersionOrOptions, ...rest)
  host.fileExists = (fileName) => isVirtual(fileName) || fileExists(fileName)
  host.writeFile = () => undefined
  const program = ts.createProgram([virtualName], options, host)
  const checked = program.getSourceFiles().some((file) => isVirtual(file.fileName))
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .filter((diagnostic) => diagnostic.file !== undefined && isVirtual(diagnostic.file.fileName))
    .map((diagnostic) => `TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`)
  return { checked, diagnostics }
}

describe('the exact binding collector type-checks against the pinned compiler (ZCTX-030RC5 N1)', () => {
  it('reads only properties the TypeScript AST nodes have', () => {
    const { checked, diagnostics } = collectorDiagnostics()
    expect(checked).toBe(true) // the virtual file is in the program, so the empty list below is a real pass
    expect(diagnostics).toEqual([])
  })

  it('the check bites: the guard that shipped the N1 defect is reported', () => {
    const { diagnostics } = collectorDiagnostics({ from: 'statement.moduleSpecifier !== undefined', to: 'statement.moduleSource === undefined' })
    expect(diagnostics).toEqual(["TS2339: Property 'moduleSource' does not exist on type 'ExportDeclaration'."])
  })
})
