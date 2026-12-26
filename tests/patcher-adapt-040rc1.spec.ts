/**
 * ZCTX-040RC1 — obsolete adaptation rule + dual-host limitFor for 0.4.0-rc.1.
 *
 * On 0.4.0-rc.1 the official compaction-basic was rebuilt (summaryToolResultLimits
 * + shorten → pruneContent(content, limits)) and the pruner's
 * pruneContent(blocks, limits) now takes a limits config object. The record ops
 * that added the numeric limitChars parameter are obsolete there; the record's
 * remaining dedup/pruning ops stay alive and limitFor returns a value that
 * serves both pruneContent signatures.
 */
import { describe, expect, it } from 'vitest'
import {
  adaptOps,
  HAND_ADAPTED_OPS,
  normalizeEntry,
  SUPPORTED,
  type ZctxPatchFileEntry,
} from '../patcher/zctx-patch.mjs'

const PRUNER = 'dsh/node_modules/@deepseek-ai/dsh-compaction-tool-result-pruner/lib/index.js'
const BASIC = 'dsh/node_modules/@deepseek-ai/dsh-compaction-basic/lib/index.js'

describe('obsolete adaptation rule (ZCTX-040RC1)', () => {
  const record = {
    targetPath: 'lib/fake.js',
    pristineSha256: '0'.repeat(64),
    presenceMarker: '// marker',
    ops: [
      { anchor: '\toldCall();\n', replacement: '\tnewCall();\n' },
      { anchor: '\talive();\n', replacement: '\talivePatched();\n' },
    ],
  } as unknown as ZctxPatchFileEntry

  it('drops a dead record op whose rule is obsolete — OBSOLETE, not DRIFTED, no op emitted', () => {
    const adapted = adaptOps('\talive();\n', record, [{ replaces: '\toldCall();\n', kind: 'obsolete', witness: 'alive();' }] as never)
    expect(adapted.drifted).toBe(false)
    expect(adapted.faces.map((face) => face.kind)).toEqual(['OBSOLETE', 'ALIVE'])
    expect(adapted.ops).toEqual([{ anchor: '\talive();\n', replacement: '\talivePatched();\n' }])
  })

  it('an obsolete rule without its positive witness stays DRIFTED (fail-closed: an unrelated future drift is not silently accepted)', () => {
    const noWitness = adaptOps('\talive();\n', record, [{ replaces: '\toldCall();\n', kind: 'obsolete' }] as never)
    expect(noWitness.drifted).toBe(true)
    expect(noWitness.faces.map((face) => face.kind)).toEqual(['DRIFTED', 'ALIVE'])
    const wrongWitness = adaptOps('\talive();\n', record, [{ replaces: '\toldCall();\n', kind: 'obsolete', witness: 'redesigned-mark-absent' }] as never)
    expect(wrongWitness.drifted).toBe(true)
    expect(wrongWitness.faces.map((face) => face.kind)).toEqual(['DRIFTED', 'ALIVE'])
  })

  it('an obsolete rule never fires while its anchor is alive — the alive op is kept as recorded', () => {
    const adapted = adaptOps('\toldCall();\n\talive();\n', record, [{ replaces: '\toldCall();\n', kind: 'obsolete', witness: 'alive();' }] as never)
    expect(adapted.faces.map((face) => face.kind)).toEqual(['ALIVE', 'ALIVE'])
    expect(adapted.ops).toHaveLength(2)
  })

  it('the 0.4.0-rc.1 rule table obsoletes the redesigned compaction ops only, with witnesses, pinned to the record anchors', () => {
    const basic = HAND_ADAPTED_OPS[BASIC] ?? []
    const basicObsolete = basic.filter((rule) => rule.kind === 'obsolete')
    expect(basicObsolete).toHaveLength(1)
    expect(basicObsolete[0]!.witness).toBe('summaryToolResultLimits')
    const basicRecord = normalizeEntry(SUPPORTED['0.2.2-rc.3']!).find((file) => file.targetPath === BASIC)!
    expect(basicObsolete[0]!.replaces).toBe(basicRecord.ops[0]!.anchor)
    const pruner = HAND_ADAPTED_OPS[PRUNER] ?? []
    const prunerObsolete = pruner.filter((rule) => rule.kind === 'obsolete')
    expect(prunerObsolete).toHaveLength(3)
    for (const rule of prunerObsolete) expect(rule.witness).toBe('pruneContent(blocks, limits)')
    // The obsolete anchors are exactly the record ops that drifted on 0.4.0-rc.1.
    const entry = normalizeEntry(SUPPORTED['0.2.2-rc.3']!).find((file) => file.targetPath === PRUNER)!
    const obsoleteAnchors = prunerObsolete.map((rule) => rule.replaces)
    expect(obsoleteAnchors).toEqual(entry.ops.slice(0, 3).map((op) => op.anchor))
  })
})

describe('dual-host limitFor (ZCTX-040RC1)', () => {
  it('the record limitFor returns a limits config object that also coerces to the numeric cap', () => {
    const entry = normalizeEntry(SUPPORTED['0.2.2-rc.3']!).find((file) => file.targetPath === PRUNER)!
    const limitFor = entry.ops.find((op) => op.replacement.includes('limitFor(declared, opts) {'))!
    expect(limitFor.replacement).toContain('return void 0')
    expect(limitFor.replacement).toContain('Object.defineProperty(limits, "valueOf"')
    expect(limitFor.replacement).toContain('enumerable: false')
    // The runtime contract the text relies on: Object.keys sees only the three
    // config keys (resolveConfig accepts the object) while <= /> comparisons
    // coerce it to the numeric cap (the 0.2.2/0.3.0 numeric limitChars shape).
    const limits: Record<string, unknown> = { thresholdChars: 5000, headChars: 1, tailChars: 1 }
    Object.defineProperty(limits, 'valueOf', { value: () => 5000, enumerable: false })
    expect(Object.keys(limits)).toEqual(['thresholdChars', 'headChars', 'tailChars'])
    expect(4000 <= (limits as unknown as number)).toBe(true)
    expect(6000 <= (limits as unknown as number)).toBe(false)
  })
})
