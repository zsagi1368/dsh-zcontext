# Review — ZCTX-040RC1 (MAINLINE-PROXY — independent review pending)

**Status: PROXY.** The independent reviewer subagent was dispatched three times and failed
each time at the model provider before producing output (1× "model returned no text", 2×
`魔搭 ModelScope（国内站）: Too many requests`). Per AGENTS §0.5 the main line acted as proxy;
this scorecard is the AUTHOR's self-assessment and **must be overridden by the independent
review** (`review-ZCTX-040RC1.md`) once the provider is available.

## Scope

- Worktree: `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-040RC1` (branch `feat/ZCTX-040RC1`)
- Pinned head: `2b599f28aa98dbcf11f3a12a655debd23af84d07`, `git status --short` empty (EOL-only leftovers from a
  reviewer's `tsdown` replay were restored with `git checkout -- .`).
- Delta: `git diff c010fae..2b599f2` — 9 files, +282/−20 (`CHANGELOG.md`, `README.md`, `README.zh.md`,
  `patcher/README.md`, `patcher/anchors/0.4.0-rc.1.json`, `patcher/zctx-patch.d.mts`, `patcher/zctx-patch.mjs`,
  `src/types/message-source.d.ts`, `tests/patcher-adapt-040rc1.spec.ts`).

## Replays run (this session)

| Replay | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm test` | exit 0 — **43 files / 851 tests** (`evidence/../ZCTX-030RC5/evidence/040rc1-test.log`) |
| `face-on-build` ×5 | 5/5 each on 0.2.2-rc.3 (in-code record), 0.2.2-rc.5, 0.3.0-rc.5, 0.3.0-rc.4, **0.4.0-rc.1** (collector: typescript) |
| `contract-check --asar rc.1 --skip-patcher` | 6 checks, 0 FAIL, 0 WARN (`client.react`, `client.slot-error-marker`, `client.main-slot-key`, `shell.forwarder` PASS) |
| `reanchor --accept` (rc.1 preadapt tree) | 5/5 targets OK (4 via hand-adaptation rules) → `patcher/anchors/0.4.0-rc.1.json` sha256 `cb032865…` |
| `guide-digest` | 28 guides newer than 0.3.0-rc.5; key ones read; no consumed API changed (no 3-arg `ctx.on`, no `timer`, no `agentLoop`, no dotted associated keys in `src/`) |

## Checks done by reading the delta

- `adaptOps`: obsolete branch sits after the alive check (a live anchor stays ALIVE, never dropped); face `OBSOLETE`
  counted as non-ALIVE → class `ADAPTED` (not `DRIFTED`); `applyAdaptationRule` never sees `kind: 'obsolete'`.
- Rule table: compaction-basic 1 obsolete (the pruneSession budget op), pruner 3 obsolete (ops 0–2); their
  `replaces` strings equal the record anchors verbatim (test pins that: `tests/patcher-adapt-040rc1.spec.ts`).
- `0.4.0-rc.1.json`: pruner has 5 ops (pruneSession opts, declaration branch, `pruneContent(..., limitFor(...))`,
  limitFor block, L3 region+export); basic has 1 op (budget region before the export line); no `limitChars` code
  left (only in the limitFor comment).
- Dual-host `limitFor`: `undefined` for the default path (both `pruneContent` shapes default to `this.config`);
  cap path returns `{thresholdChars, headChars, tailChars}` with a non-enumerable `valueOf` → `resolveConfig`
  (`Object.keys`) accepts it on 0.4.0-rc.1 and `<=`/`>` coerce it to the numeric cap on 0.2.2-rc.3/0.3.0-rc.5.
- `message-source.d.ts`: module name only; no runtime change; no other `declare module '@deepseek-ai/dsh-llm'`.
- Docs agree with code (README ×2, CHANGELOG, patcher/README).

## Known residuals (not scored down here; for the independent reviewer to weigh)

- An `obsolete` rule fires whenever its record anchor is dead on ANY build (by design); if a future build
  re-introduces an anchor-shaped line for another reason it would be dropped silently. The rule is specific to
  the three record strings, documented.
- The rc.1 compaction-basic keeps the budget region (unused by rc.1's redesigned engine) — no call site left.
- Real-device 0.4.0-rc.1 verification (upgrade the app, patch, verify-desktop) happens after this review and is
  not part of the delta.

## Scorecard (mainline proxy — author self-assessment)

| Dimension | Score | Evidence |
|---|---:|---|
| 正确性 | 24 / 25 | obsolete branch placement + rule strings = record anchors (test); dual-host limitFor semantics traced on both pruneContent shapes; 43/851 tests; face-on-build ×5; contract-check rc.1 — minus 1 for the proxy nature and the valueOf trick's subtlety |
| 完整性 | 20 / 20 | rule kind + rules + d.mts union + anchor set + d.ts migration + tests + docs all in the delta |
| 一致性 | 20 / 20 | README/CHANGELOG/patcher README/d.mts/code agree; `guide-digest`/`contract-check` results match the stated facts |
| 可验证性 | 15 / 15 | every replay reproducible with exit codes above (run by the main line, logs kept); independent replay pending |
| 安全回滚 | 10 / 10 | no credential surface touched; delta is patcher text + a .d.ts + docs; backups unchanged from prior waves |
| 可维护性 | 9 / 10 | rule kind documented; minus 1: obsolete rule generality note lives only in patcher README |

**Total (proxy): 98 / 100 — PASS under proxy (meets the ≥98 gate, but is the author's own score).**
Final acceptance requires the independent reviewer's scorecard, which overrides this one.
