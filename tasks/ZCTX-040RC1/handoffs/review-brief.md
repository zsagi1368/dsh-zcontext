# Review brief — ZCTX-040RC1 (official desktop 0.4.0-rc.1 adaptation)

You are the independent reviewer (not the author). Follow-up to ZCTX-HARDEN (main c010fae, review 100/100).
This wave adapts dsh-zcontext to the freshly shipped official desktop **0.4.0-rc.1**.

## Where

- Worktree (READ ONLY — write nothing there; `git status --short` must stay empty):
  `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-040RC1`
- Pinned head: `2b599f28aa98dbcf11f3a12a655debd23af84d07` (branch `feat/ZCTX-040RC1`). Check first and last.
- Delta: `git diff c010fae..2b599f2` — 9 files, +282/−20.
- node_modules in the worktree is a junction to the main tree's `node_modules` (same deps).

## What changed (verify by replay)

| Item | Claimed change | Where |
|---|---|---|
| Official 0.4.0-rc.1 redesigned compaction | new rule kind `kind: 'obsolete'` in `HAND_ADAPTED_OPS`: a dead record op with no counterpart in the new build is dropped (face `OBSOLETE`, never re-anchored) — triggers only when the anchor is dead; alive anchors stay `ALIVE` | `patcher/zctx-patch.mjs` (`applyAdaptationRule` docblock, `adaptOps` obsolete branch, 4 new rule entries: 1 compaction-basic + 3 pruner) |
| Dual-host `limitFor` | record op 6's replacement text: `limitFor` returns `undefined` (uniform config) or a `{thresholdChars, headChars, tailChars}` limits object for 0.4.0+ whose non-enumerable `valueOf` coerces to the numeric cap the 0.2.2/0.3.0 `limitChars` comparisons use | `patcher/zctx-patch.mjs` (SUPPORTED 0.2.2-rc.3 pruner op 6) |
| rc.1 anchor set | `patcher/anchors/0.4.0-rc.1.json` landed via `reanchor --accept` on `%LOCALAPPDATA%\zctx-patch\preadapt\0.4.0-rc.1\app`; 5 targets: llm-pi-ai 7 ops, agent-loop 4 (incl. added `SessionLogOffset` import), session 1, compaction-basic 1 (budget region only), pruner 5 | `patcher/anchors/0.4.0-rc.1.json` |
| Types | `src/types/message-source.d.ts`: `declare module '@deepseek-ai/dsh-llm'` → `'@deepseek-ai/dsh-llm/types'` (upgrade guide `v0.4.0-alpha.3/llm-type-map-declarations`; type-only) | `src/types/message-source.d.ts` |
| d.mts | `AdaptationRule.kind` union + `AdaptedFace.kind` gain `'obsolete'` / `'OBSOLETE'` | `patcher/zctx-patch.d.mts` |
| Tests | new `tests/patcher-adapt-040rc1.spec.ts` (4): obsolete drop; obsolete never fires when anchor alive; rule table obsoletes exactly record ops 0–2 of pruner + 1 of basic; dual-host limitFor text + coercion contract | `tests/patcher-adapt-040rc1.spec.ts` |
| Docs | README.md / README.zh.md supported-host-versions paragraph (verified on 0.4.0-rc.1...), CHANGELOG Unreleased section, patcher/README.md (obsolete kind + rc.1 anchor set + 0.4.0 redesign note) | CHANGELOG.md, README.md, README.zh.md, patcher/README.md |

## Facts about 0.4.0-rc.1 the author relies on (verify yourself if cheap)

- `dsh-compaction-basic` (rc.1) no longer calls `pruneSession` on the pressure path; it builds `compactRange(..., { ..., toolResultLimits: spec.summaryToolResultLimits })` and `shorten: (content, limits) => this.ctx.get("toolResultPruner")?.pruneContent(content, limits) ?? null`; `pruneContent(blocks, limits)` exists in rc.1 `dsh-compaction-tool-result-pruner` with `resolveConfig(limits)` validation.
- Guides newer than 0.3.0-rc.5: 28 (see `evidence/040rc1-evidence.txt` last line and `I:\Dev\ZCode\workbuddy\tasks\ZCTX-030RC5\evidence\guides-040rc1-key.txt`).
- Extracted rc.1 modules for reading: `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\del\20261226-040rc1-extract\` (`dsh-compaction-basic.js`, `dsh-compaction-tool-result-pruner.js`).

## Replays you may run (read-only toward the app, profile, del/)

```
pnpm lint
pnpm test                 # expected 43 files / 851 tests
node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-110448/app.asar     # 0.2.2-rc.3 (in-code record)
node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-211137/app.asar     # 0.2.2-rc.5
node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261225-102340/app.asar     # 0.3.0-rc.5
node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.3.0-rc.4/app/resources/app.asar"
node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.4.0-rc.1/app/resources/app.asar"
node upgrade/contract-check.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.4.0-rc.1/app/resources/app.asar" --skip-patcher
```

Do NOT start the desktop app (it is running normally, 0.3.0-rc.5, no DevTools port). Do not install anything.
Do not run a model conversation.

## Evidence files

- `I:\Dev\ZCode\workbuddy\tasks\ZCTX-040RC1\evidence\040rc1-evidence.txt` — reanchor result, anchor hash, face-on-build five builds, contract-check on rc.1, guide count
- `I:\Dev\ZCode\workbuddy\tasks\ZCTX-030RC5\evidence\040rc1-test.log` — test log 43 files / 851 tests
- `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\del\20261226-040rc1-extract\` — rc.1 compaction modules (read-only extracts)

## Constraints

- Write ONLY your report file (below). Bounded windows; no whole-package reading.
- Every dimension score needs evidence (file:line, command output, hash). No evidence = 0 for that dimension.
- List what you could not verify. Do not state a pass you did not replay.

## Output

Write `I:\Dev\ZCode\workbuddy\tasks\ZCTX-040RC1\handoffs\review-ZCTX-040RC1.md`:
1. Pinned head + delta stat + clean-tree confirmation.
2. Findings: any `[blocker]` / `[suggestion]` with file:line and failing replay; else "none".
3. Replays run (exit codes, counts).
4. Scorecard: 正确性 25 · 完整性 20 · 一致性 20 · 可验证性 15 · 安全回滚 10 · 可维护性 10, evidence per dimension, total, hard-fail check.
5. Could not verify.
6. If below 98: one line per missing point.

Reply with: findings count, six scores, total, report path.
