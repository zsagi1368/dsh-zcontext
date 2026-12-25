/**
 * ZCTX-030RC5 — hand-adaptation rules + patch text face.
 *
 * The first 0.3.0 upgrade exposed a blind spot of anchor liveness: every
 * anchor string of the agent-loop target stayed at count==1 while the module
 * scope lost `SessionLogOffset`, which the inlined GuardObserver reads (a
 * ReferenceError on the second model request). These tests pin the two
 * mechanisms that close it: adaptation rules resolve to EXACT literal ops,
 * and the patch text face refuses text whose read bindings are missing or
 * whose declared names collide.
 */
import { describe, expect, it } from 'vitest'
import {
  adaptOps,
  HAND_ADAPTED_OPS,
  normalizeEntry,
  patchFile,
  patchTextFace,
  SUPPORTED,
  topLevelBindings,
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

/** A 0.3.0-shaped agent-loop bundle: both hunk anchors, the new export line, no SessionLogOffset. */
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

describe('patch text face (ZCTX-030RC5)', () => {
  it('topLevelBindings: imports (incl. `as`), declarations, export names — not comments or templates', () => {
    const text = [
      'import { a as b, c } from "m";',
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
    const names = topLevelBindings(text)
    expect([...names].sort()).toEqual(['X', 'b', 'c', 'delta', 'note'])
  })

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

  it('patchFile without a target path (generic fixtures) runs no face', () => {
    const result = patchFile('a', { targetPath: 'lib/generic.js', pristineSha256: '0'.repeat(64), presenceMarker: 'a-b', ops: [{ anchor: 'a', replacement: 'a-b' }] })
    expect(result.ok).toBe(true)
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
