/**
 * ZCTX-030RC5 — hand-adaptation rules + patch text face.
 *
 * The first 0.3.0 upgrade exposed a blind spot of anchor liveness. On rc.4/rc.5
 * the two hunk anchors of the agent-loop target stayed at count==1 and only the
 * trailing `export { … };` line had drifted — so once that line is re-anchored,
 * liveness alone passes a build whose module scope lost `SessionLogOffset`,
 * which the inlined GuardObserver reads (a ReferenceError on the second model
 * request). These tests pin the two mechanisms that close it: adaptation rules
 * resolve to EXACT literal ops, and the patch text face refuses text whose read
 * bindings are missing or whose declared names collide.
 */
import { describe, expect, it } from 'vitest'
import {
  adaptOps,
  HAND_ADAPTED_OPS,
  heuristicTopLevelBindings,
  normalizeEntry,
  patchFile,
  patchTextFace,
  SUPPORTED,
  topLevelBindings,
  topLevelBindingsDetailed,
  type ZctxPatchFileEntry,
} from '../patcher/zctx-patch.mjs'

const AGENT_LOOP = 'dsh/node_modules/@deepseek-ai/dsh-agent-loop/lib/index.js'
const OLD_EXPORT =
  'export { AgentLoop, AgentLoop as default, CONFIGURED_AGENT_IDENTITIES_KEY, DEFAULT_MAX_PARALLEL_TOOL_CALLS };'
const NEW_EXPORT = 'export { AgentLoop, AgentLoop as default, DEFAULT_MAX_PARALLEL_TOOL_CALLS };'
const SESSION_IMPORT = 'import { ToolCallRecovery, isReplacementSurfaceEvent } from "@deepseek-ai/dsh-session";'
const ADDED_IMPORT =
  'import { SessionLogOffset, ToolCallRecovery, isReplacementSurfaceEvent } from "@deepseek-ai/dsh-session";'

function record(): ZctxPatchFileEntry {
  const entry = SUPPORTED['0.2.2-rc.3']
  if (entry === undefined) throw new Error('record anchor set missing')
  return normalizeEntry(entry).find((file) => file.targetPath === AGENT_LOOP)!
}

/** A 0.3.0-shaped agent-loop bundle: both hunk anchors, the new export line, no SessionLogOffset import. */
function build030(lines: readonly string[] = [SESSION_IMPORT], exportLine = NEW_EXPORT): string {
  return [
    'import { Service } from "@deepseek-ai/cordis";',
    ...lines,
    'class AgentLoop {',
    '\tconstructor(session) {',
    '\t\tthis.runtimeContext = new RuntimeContextProjection(this.ctx, session);',
    '\t}',
    '\tbuildRequest() {',
    '\t\treturn Object.freeze({',
    '\t\t\tsessionId: this.session.id,',
    '\t\t\tsignal',
    '\t\t}));',
    '\t}',
    '}',
    exportLine,
  ].join('\n')
}

const adapt = (text: string) => adaptOps(text, record(), HAND_ADAPTED_OPS[AGENT_LOOP] ?? [])
const patchedTextOf = (text: string, ops: ZctxPatchFileEntry['ops']): string => {
  const patched = patchFile(text, { ...record(), ops })
  return patched.ok ? patched.text ?? '' : `REFUSED: ${patched.ok === false && patched.reason}`
}

describe('top-level binding collectors (ZCTX-030RC5)', () => {
  it('heuristic: column-0 imports (incl. `as`), declarations and export locals — not comments, templates or indented lines', () => {
    const text = [
      'import { a as b, c } from "m";',
      'import * as ns from "n";',
      '/* a comment that mentions',
      'const ghost = 1;',
      '*/',
      'const note = `line one',
      'const phantom = 2;',
      '`;',
      'var X = class {};',
      'function delta() {}',
      '\tconst indented = 1;',
      'export { X, delta };',
    ].join('\n')
    expect([...heuristicTopLevelBindings(text)].sort()).toEqual(['X', 'b', 'c', 'delta', 'note', 'ns'])
  })

  it('heuristic: every declarator of a single-line statement and every destructuring pattern is seen', () => {
    const text = [
      'const a = 1, SessionLogOffset = 2;',
      'const [c, d = 1, ...rest] = x;',
      'const { e, f: g, h: { i }, ...j } = y;',
      'export { a as exported };',
      'export { reexported } from "m";',
    ].join('\n')
    const names = heuristicTopLevelBindings(text)
    for (const name of ['a', 'SessionLogOffset', 'c', 'd', 'rest', 'e', 'g', 'i', 'j']) expect(names.has(name), name).toBe(true)
    expect(names.has('exported')).toBe(false) // an export alias is not a binding
    expect(names.has('reexported')).toBe(false) // `export … from` binds nothing
  })

  it('both collectors: `export { local as alias }` binds the LOCAL name only — an alias never satisfies a read', () => {
    const text = 'const foo = 1;\nexport { foo as SessionLogOffset };'
    for (const names of [topLevelBindings(text), heuristicTopLevelBindings(text)]) {
      expect(names.has('foo')).toBe(true)
      expect(names.has('SessionLogOffset')).toBe(false)
    }
  })

  it('both collectors: `export … from "m"` binds nothing in THIS module — a re-exported name is not a local binding (review N1)', () => {
    // The exact collector judged this by a property the AST node does not have, so every re-export counted as a binding.
    const reExports = [
      'export { SessionLogOffset } from "@deepseek-ai/dsh-session";',
      'export type { SessionLogOffset } from "@deepseek-ai/dsh-session";',
      'export { type SessionLogOffset, other } from "@deepseek-ai/dsh-session";',
      'export { SessionLogOffset as default } from "@deepseek-ai/dsh-session";',
    ]
    for (const line of reExports) {
      for (const names of [topLevelBindings(line), heuristicTopLevelBindings(line)]) expect([...names], line).toEqual([])
    }
    for (const line of ['export * from "y";', 'export * as ns from "y";']) {
      // `export * as ns` exports a namespace of "y"; it declares no local `ns` here.
      expect([...topLevelBindings(line)], line).toEqual([])
    }
  })

  it('exact collector: without a module, a type-only element of `export { … }` is not a value binding', () => {
    const names = topLevelBindings('const local = 1;\nexport { type local as Shape, local };\nexport type { local as Other };')
    expect(names.has('local')).toBe(true)
    // `Other` is type-only; `Shape` is an export alias (the local is `local`).
    for (const alias of ['Shape', 'Other']) expect(names.has(alias), alias).toBe(false)
  })

  it('the exact collector runs wherever the TypeScript compiler resolves and reads the syntax tree', () => {
    const text = 'class Wrapped {\n\tmethod() {\n\t\tconst inner = 1;\n\t}\n}\nvar a = 1, SessionLogOffset = 2;\nconst s = "const fake = 1";\n'
    expect(topLevelBindingsDetailed(text).collector).toBe('typescript')
    const names = topLevelBindings(text)
    expect([...names].sort()).toEqual(['SessionLogOffset', 'Wrapped', 'a', 's'])
    // Stated difference from the heuristic: for the syntax tree an indented
    // top-level declaration is still a binding.
    expect(topLevelBindings('function f() {}\n\tconst indentedTopLevel = 1;\n').has('indentedTopLevel')).toBe(true)
    expect(heuristicTopLevelBindings('function f() {}\n\tconst indentedTopLevel = 1;\n').has('indentedTopLevel')).toBe(false)
  })
})

describe('patch text face (ZCTX-030RC5)', () => {
  it('refuses live anchors whose inlined text reads a binding the build lost (the 0.3.0 trap)', () => {
    const trap = build030([SESSION_IMPORT], OLD_EXPORT) // record anchors all alive, SessionLogOffset gone
    const result = patchFile(trap, record())
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.reason).toContain('dependency-missing: SessionLogOffset')
  })

  it('refuses a declared name the official bundle already owns', () => {
    const collision = `const verifyMonotonic = () => {};\n${build030()}`
    const { ops } = adapt(collision)
    const result = patchFile(collision, { ...record(), ops })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.reason).toContain('name-collision: verifyMonotonic')
    expect(patchTextFace(collision, collision, { ...record(), ops }).problems.map((problem) => `${problem.kind}: ${problem.name}`)).toContain('name-collision: verifyMonotonic')
  })

  it('refuses a build that only RE-EXPORTS the read name — a re-export is not a local binding (review N1)', () => {
    const text = build030([SESSION_IMPORT, 'export { SessionLogOffset } from "@deepseek-ai/dsh-session";'], OLD_EXPORT)
    const recordResult = patchFile(text, record())
    expect(recordResult.ok).toBe(false)
    expect(recordResult.ok === false && recordResult.reason).toContain('dependency-missing: SessionLogOffset')
    // The rule still supplies the import: an import next to a re-export of the same name is legal.
    const { ops } = adapt(text)
    expect(ops.at(-1)).toEqual({ anchor: SESSION_IMPORT, replacement: ADDED_IMPORT })
    const patched = patchFile(text, { ...record(), ops })
    expect(patched.ok).toBe(true)
  })

  it('an op inside a function body cannot declare at module scope — a same-named module binding is not a collision (review N3)', () => {
    const pristine = ['const guardSink = () => 1;', 'function run(info) {', '\treturn info;', '}', ''].join('\n')
    // An anchor that carries its own indentation: the match starts right after the newline, so "starts the line" is not enough.
    const inFunction = { anchor: '\treturn info;', replacement: '\tconst guardSink = (value) => value;\n\treturn guardSink(info);' }
    const atColumn0 = { anchor: 'function run(info) {', replacement: 'const guardSink = (value) => value;\nfunction run(info) {' }
    const face = (ops: ZctxPatchFileEntry['ops']) =>
      patchTextFace(pristine, pristine, { presenceMarker: 'a-b', ops, targetPath: 'lib/none.js', pristineSha256: '0'.repeat(64) }).problems
    // The exact collector is indentation-blind: it DOES see `guardSink` in the hunk's text.
    expect(topLevelBindings(inFunction.replacement).has('guardSink')).toBe(true)
    // …but the hunk sits on an indented line, so what it declares is function-scoped.
    expect(face([inFunction])).toEqual([])
    // The same text at column 0 is a module-scope declaration and collides.
    expect(face([atColumn0]).map((problem) => `${problem.kind}: ${problem.name}`)).toEqual(['name-collision: guardSink'])
  })

  it('no target path → no face and no collector; a path outside PATCH_TEXT_READS still runs the face (empty read list) and names its collector', () => {
    const generic = { presenceMarker: 'a-b', ops: [{ anchor: 'a', replacement: 'a-b' }] }
    // No `targetPath` at all: outside the declared entry type on purpose —
    // `patchFile` must still work for it (legacy single-op callers).
    const unnamed = patchFile('a', generic as unknown as ZctxPatchFileEntry)
    expect(unnamed.ok).toBe(true)
    expect(unnamed.collector).toBeUndefined()
    const otherPath = patchFile('a', { ...generic, targetPath: 'lib/generic.js', pristineSha256: '0'.repeat(64) })
    expect(otherPath.ok).toBe(true)
    expect(otherPath.collector).toBe('typescript')
  })

  it('names the binding collector it ran with', () => {
    const result = patchFile(build030(), { ...record(), ops: adapt(build030()).ops })
    expect(result.collector).toBe('typescript')
  })
})

describe('hand-adaptation rules (ZCTX-030RC5)', () => {
  it('0.3.0 shape: trailing export line re-anchored, missing import added, all ops literal', () => {
    const text = build030()
    const { ops, faces, drifted } = adapt(text)
    expect(drifted).toBe(false)
    expect(faces.map((face) => face.kind)).toEqual(['ALIVE', 'ALIVE', 'ADAPTED-lastLine', 'ADDED'])
    expect(faces[2].was).toBe(OLD_EXPORT)
    expect(ops[2]).toEqual({ anchor: NEW_EXPORT, replacement: expect.stringContaining(NEW_EXPORT) })
    expect(ops[2].replacement.startsWith('//#region lib/types/zctx-guard-observe.js\n')).toBe(true)
    expect(ops[3]).toEqual({ anchor: SESSION_IMPORT, replacement: ADDED_IMPORT })
    const patched = patchFile(text, { ...record(), ops })
    expect(patched.ok).toBe(true)
    const patchedText = patched.ok ? patched.text ?? '' : ''
    expect(patchedText.split(ADDED_IMPORT)).toHaveLength(2)
    expect(topLevelBindings(patchedText).has('SessionLogOffset')).toBe(true)
  })

  it('is a no-op when the build already imports the binding and every record anchor is alive', () => {
    const text = build030([SESSION_IMPORT, 'import { SessionLogOffset } from "@deepseek-ai/dsh-session";'], OLD_EXPORT)
    const { ops, faces, drifted } = adapt(text)
    expect(drifted).toBe(false)
    expect(faces.map((face) => face.kind)).toEqual(['ALIVE', 'ALIVE', 'ALIVE'])
    expect(ops).toEqual([...record().ops])
  })

  it('a declaration the module already carries satisfies ensureImport — never a duplicate binding (review S1)', () => {
    for (const declaration of ['class SessionLogOffset {}', 'const a = 1, SessionLogOffset = 2;']) {
      const text = build030([SESSION_IMPORT, declaration])
      const { ops, faces, drifted } = adapt(text)
      expect(drifted, declaration).toBe(false)
      expect(faces.map((face) => face.kind), declaration).toEqual(['ALIVE', 'ALIVE', 'ADAPTED-lastLine'])
      const patchedText = patchedTextOf(text, ops)
      expect(patchedText.startsWith('REFUSED'), declaration).toBe(false)
      // The name is bound exactly once in the pristine module and no import was added.
      expect(patchedText.includes(ADDED_IMPORT), declaration).toBe(false)
      expect(topLevelBindings(text).has('SessionLogOffset'), declaration).toBe(true)
    }
  })

  it('the trap build still lands whole: record anchors alive, so the rule alone supplies the import', () => {
    const trap = build030([SESSION_IMPORT], OLD_EXPORT)
    const { ops, drifted } = adapt(trap)
    expect(drifted).toBe(false)
    expect(ops.at(-1)).toEqual({ anchor: SESSION_IMPORT, replacement: ADDED_IMPORT })
    expect(patchFile(trap, { ...record(), ops }).ok).toBe(true)
  })

  it('drifts loudly when the dependency module is no longer imported at all', () => {
    const { faces, drifted } = adapt(build030([]))
    expect(drifted).toBe(true)
    expect(faces.at(-1)).toMatchObject({ kind: 'DRIFTED', anchor: 'ensureImport SessionLogOffset from @deepseek-ai/dsh-session' })
  })

  it('drifts loudly when the file does not end with a single `export { … };` line', () => {
    const text = build030([SESSION_IMPORT], 'module.exports = AgentLoop;')
    const { faces, drifted } = adapt(text)
    expect(drifted).toBe(true)
    expect(faces.filter((face) => face.kind === 'DRIFTED').map((face) => face.anchor)).toEqual([OLD_EXPORT])
  })
})
