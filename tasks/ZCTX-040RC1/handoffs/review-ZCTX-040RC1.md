# Independent Review — ZCTX-040RC1 (official desktop 0.4.0-rc.1 adaptation)

Reviewer: independent reviewer subagent (not the author). Date: 2026-12-26.
Scope: delta `c010fae..2b599f2` in `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-040RC1`.
This scorecard overrides the mainline-proxy scorecard (`review-ZCTX-040RC1-mainline-proxy.md`, 98/100, author self-assessment).

## 1. Pin, delta, clean tree

- Head: `2b599f28aa98dbcf11f3a12a655debd23af84d07` on `feat/ZCTX-040RC1` (branch checked out; single commit `2b599f2` above `c010fae`).
- `git status --short` empty at start, after lint, after full vitest, after each face-on-build/contract-check replay, and after the final replay (`CLEAN` / `CLEAN_CHECK_DONE` / `CLEAN_END` markers in session output).
- Delta: `git diff --stat c010fae..2b599f2` = 9 files, +282 / −20 (under the 600-line review cap):
  `CHANGELOG.md`, `README.md`, `README.zh.md`, `patcher/README.md`, `patcher/anchors/0.4.0-rc.1.json` (new), `patcher/zctx-patch.d.mts`, `patcher/zctx-patch.mjs`, `src/types/message-source.d.ts`, `tests/patcher-adapt-040rc1.spec.ts` (new).
- `sha256sum patcher/anchors/0.4.0-rc.1.json` = `cb0328658fbfeb830d5ca2b7545d4dc3dedef116bfaf29da2d4e2a8b19f088f4` — matches `evidence/040rc1-evidence.txt:5` and the `generatedAt`/`sourceReport` in the file.

## 2. Findings

**0 [blocker], 4 [suggestion].** No failing replay.

1. **[suggestion] `README.md:80` / `README.zh.md:80`** — "The plugin itself is verified on `0.4.0-rc.1` (and `0.3.0-rc.5`)" states a stronger verification status than the evidence at `2b599f2`. `README.md:76` still says the desktop composition is machine-verified only on `0.3.0-rc.5` (`verify-desktop 7/7`, ZCTX-030RC5), and `tasks/ZCTX-040RC1/progress.md` step 8 puts the app upgrade + `verify-desktop 7/7 on 0.4.0-rc.1` **after** merge. At this head the rc.1 evidence is only `contract-check` 6 checks / 0 FAIL / 0 WARN and `face-on-build` 5/5. Fix: either qualify the sentence (e.g. "contract-check 6/6 and face-on-build 5/5 on 0.4.0-rc.1; real-app verify-desktop lands with the upgrade step") or land the "verified" wording only together with step 8's real-device 7/7. Non-blocking for intermediate merge; blocks final acceptance until step 8 evidence exists or the wording is qualified.

2. **[suggestion] `patcher/zctx-patch.mjs:1042-1053`, `patcher/zctx-patch.mjs:1094-1098`** — `kind: 'obsolete'` fires on ANY build where the record anchor count is 0, with no positive witness that the redesigned code is present (`shorten:` / `pruneContent(blocks, limits)` / `limitFor(`) and no version scoping. A future official build where that anchor dies for an unrelated reason (local rename, reflow) would classify `OBSOLETE` → target class `ADAPTED` (`zctx-patch.mjs:3038`), so `reanchor --accept` (also run by the scheduled auto pipeline) would land an anchor set that silently dropped the budget hook; previously such drift was `DRIFTED` (fail-closed). The OBSOLETE face is surfaced in `sourceReport` and the classification report, but it does not gate. Fix: let an obsolete rule carry a witness string that must be present in the new text (else `DRIFTED`), or scope obsolete rules to the builds they were verified on; add a test that a dead anchor *without* the witness stays `DRIFTED`. Non-blocking for intermediate merge; blocks final acceptance.

3. **[suggestion] `patcher/README.md:82`** — the supported-data-anchor-set list still reads "现有 `0.2.2-rc.5`、`0.3.0-rc.5`"; `0.3.0-rc.4.json` and the newly added `0.4.0-rc.1.json` are missing (pre-existing staleness, but the file is edited by this delta and other lines now list rc.1/rc.4). Fix: update the list to the four files in `patcher/anchors/`. Non-blocking for intermediate merge; blocks final acceptance (docs sync).

4. **[suggestion] `tests/patcher-adapt-040rc1.spec.ts:47-56`** — test 3 pins the pruner obsolete anchors against `record.ops.slice(0, 3).map(op => op.anchor)` but for compaction-basic only asserts the obsolete rule count is 1; it never asserts the basic rule's `replaces` equals record op 0's anchor (`\t\tif (prune !== void 0) {\n\t\t\tprune.pruneSession(agent.session);`). A typo there fails closed in reanchor (DRIFTED), so impact is low, but the rule string is untested. Fix: add the same anchor-equality assertion for `BASIC`. Non-blocking for intermediate merge; blocks final acceptance.

## 3. Replays run (all from the worktree, read-only)

| # | Command | Result |
|---|---|---|
| 1 | `git rev-parse HEAD && git branch --show-current && git status --short` | `2b599f28…`, `feat/ZCTX-040RC1`, status empty — exit 0 |
| 2 | `git diff --stat c010fae..2b599f2` | 9 files, +282/−20 — exit 0 |
| 3 | `pnpm lint` (`tsc --noEmit`) | exit 0, no diagnostics (Corepack printed a `packageManager` notice; `package.json` unchanged, tree clean) |
| 4 | `pnpm exec vitest run` (see note) | exit 0 — **43 files / 851 tests passed** |
| 5 | `pnpm exec vitest run tests/patcher-adapt-040rc1.spec.ts` | exit 0 — 1 file / **4 tests passed** |
| 6 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-110448/app.asar` | exit 0 — 0.2.2-rc.3, in-code record, 5 targets 0 FAIL |
| 7 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-211137/app.asar` | exit 0 — 0.2.2-rc.5, anchor set data, 5 targets 0 FAIL |
| 8 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261225-102340/app.asar` | exit 0 — 0.3.0-rc.5, anchor set data, 5 targets 0 FAIL |
| 9 | `node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.3.0-rc.4/app/resources/app.asar"` | exit 0 — 0.3.0-rc.4, anchor set data, 5 targets 0 FAIL |
| 10 | `node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.4.0-rc.1/app/resources/app.asar"` | exit 0 — 0.4.0-rc.1, anchor set data, 5 targets 0 FAIL (pristines `d4138071d53f`, `cdaa75fcde86`, `4fd9e351238c`, `00b58e6a3613`, `6123fc8414aa` = anchor set) |
| 11 | `node upgrade/contract-check.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.4.0-rc.1/app/resources/app.asar" --skip-patcher` | exit 0 — 6 checks, 0 FAIL, 0 WARN (4 PASS, 2 INFO) |
| 12 | `sha256sum patcher/anchors/0.4.0-rc.1.json` | `cb032865…f088f4` = evidence |
| 13 | `node -e` record-op/anchor count against rc.1 extracts (`del/20261226-040rc1-extract/`) | basic: record op0 = 0 hits, op1 = 1 hit, anchor op0 = 1 hit; pruner: record ops0–2 = 0 hits, ops3–7 = 1 hit each, anchor ops0–4 = 1 hit each |

Note on replay #4: ran `pnpm exec vitest run` instead of `pnpm test` because `pnpm test` = `tsdown && vitest run` and `tsdown` rewrites tracked `lib/` / `dist/` files in this read-only worktree (the proxy scorecard records EOL-only leftovers from exactly that on a prior run). Vitest itself is the same test run (43/851); `tsc --noEmit` was already replayed as lint. The author's own `pnpm test` log is at `tasks/ZCTX-030RC5/evidence/040rc1-test.log` (43 files / 851 tests) but was not relied on.

## 4. Checks by reading the delta

- `adaptOps` (`patcher/zctx-patch.mjs:1083-1119`): ALIVE branch comes first, so an obsolete rule never fires on a live anchor (test 2 pins); the obsolete branch sits before `applyAdaptationRule`, so `applyAdaptationRule` never sees `kind: 'obsolete'`; `drifted` only counts `DRIFTED`, so an OBSOLETE face yields class `ADAPTED` (`zctx-patch.mjs:3038`) and `adaptationNotes` lists it (`:3068`). Reanchor's simulated `patchFile` runs on `adapted.ops` (obsolete ops excluded), which is the patch text face gate.
- Rule table vs record: basic obsolete anchor = record `SUPPORTED['0.2.2-rc.3']` op 0 verbatim; pruner obsolete anchors = record ops 0–2 verbatim (pinned by test 3); all four are dead on rc.1 and alive on 0.2.2-rc.3/rc.5/0.3.0-rc.4/rc.5 (replays #6–#10).
- rc.1 facts verified in the extracts: `dsh-compaction-basic.js` has no `if (prune !== void 0) { prune.pruneSession(...)` (line 1555 calls `pruneSession` only on the context-overflow branch, unguarded); line 1713 `shorten: (content, limits) => …pruneContent(content, limits)`. `dsh-compaction-tool-result-pruner.js:93-95` `pruneContent(blocks, limits) { const config = limits === void 0 ? this.config : resolveConfig(limits); … }`; `resolveConfig` (`:33-46`) iterates `Object.keys(config)` and does not reject `valueOf`; `pruneSession` (`:140-154`) has identical structure to the record (ops 3–6 alive).
- Dual-host `limitFor` (`patcher/zctx-patch.mjs:1353-1376`): default/`undefined` → old patched `pruneContent(blocks, limitChars = this.config.thresholdChars)` default → `this.config.thresholdChars`; rc.1 `limits === void 0` → `this.config` (equivalent). Cap → `{thresholdChars: cap, headChars, tailChars}` with non-enumerable `valueOf` → old `<=` / `>` coerce to `cap`; rc.1 `resolveConfig` sees only the three keys and validates them; `cap >= minRepresentable` guarantees `headChars + marker + tailChars <= cap`. `codePointLength`/`PRUNE_MARKER` are top-level in rc.1 pruner and in `PATCH_TEXT_READS` (`:963`). On rc.1 no caller passes opts (basic calls `pruneSession(agent.session)`), so the limits-object branch is dormant there — no runtime path exercised but also no reachable failure.
- `patcher/anchors/0.4.0-rc.1.json`: 5 targets / 7, 4, 1, 1, 5 ops; basic keeps only the budget-region op (export line anchor `:1718` hit 1×); pruner keeps pruneSession opts, declaration branch, `pruneContent(..., this.limitFor(...))`, limitFor block, L3 region+export. No `limitChars` anchor left. `sourceReport` lists `dsh-compaction-basic:OBSOLETE`, `dsh-compaction-tool-result-pruner:OBSOLETE ×3`, matching the delta.
- `src/types/message-source.d.ts:29`: module name only, `'@deepseek-ai/dsh-llm'` → `'@deepseek-ai/dsh-llm/types'`; no other `declare module '@deepseek-ai/dsh-llm'` in `src/` (grep: only comments and runtime `import`-face specifiers in `src/host-llm.ts`, `src/adapter/host.ts` — runtime imports unchanged). Matches upgrade guide `v0.4.0-alpha.3/llm-type-map-declarations` (`tasks/ZCTX-030RC5/evidence/guides-040rc1-key.txt:169-203`: append `/types`, body unchanged, do not keep both names).
- Docs: CHANGELOG Unreleased entries, README ×2 paragraph, patcher/README `obsolete` kind + rc.1 note agree with the code and anchor set. `patcher/README.md:255` says `face-on-build` 5/5 on `0.2.2-rc.3`, `0.2.2-rc.5`, `0.3.0-rc.5`, `0.4.0-rc.1` — note `0.3.0-rc.4` is covered by replays #9 but not named in that parenthetical (not a defect; minor).
- Security quick screen: no credential/token/URL surface touched; no new filesystem or network side effect; anchor data channel still validated by the same loader and hash-gated; no changes under `del/`, profile, or app. No obvious injection/privilege issue — nothing to hand to security deep review.
- Performance: no change to hot paths; obsolete rules are linear `find` over ≤8 rules.

## 5. Scorecard

| Dimension | Score | Evidence |
|---|---:|---|
| 正确性 | 24 / 25 | Replays #4–#11 all pass; `adaptOps` ordering and classification verified at `zctx-patch.mjs:1086-1119`, `:3038`, `:3068`; record-op counts against rc.1 extracts match the 4 obsolete anchors (replay #13); dual-host `limitFor` semantics traced on both `pruneContent` shapes (extracts `pruner.js:33-46, 93-96, 140-154`; `basic.js:1555, 1713`); anchor hash matches. Minus 1: `kind: 'obsolete'` is fail-open on future non-redesign drift (finding 2). |
| 完整性 | 20 / 20 | Delta stat 9 files +282/−20 covers every claimed item: rule kind + 4 rules (`zctx-patch.mjs:1021-1027, 1036-1053`), obsolete branch (`:1094-1098`), dual-host `limitFor` (`:1353-1376`), d.mts unions (`zctx-patch.d.mts:704-711`), rc.1 anchor set (5 targets, hash `cb032865…`), d.ts migration (`message-source.d.ts:29`), 4 tests, docs ×4. |
| 一致性 | 19 / 20 | Code/d.mts/anchor set/CHANGELOG/patcher README agree; guide text matches d.ts change; README anchor-set list matches `patcher/anchors/` (4 files). Minus 1: `README.md:80` / `README.zh.md:80` "verified on 0.4.0-rc.1" is ahead of `README.md:76` + progress step 8 (finding 1); `patcher/README.md:82` stale list (finding 3). |
| 可验证性 | 15 / 15 | Every replay in §3 ran in this session with exit code and output; anchor sha256 reproduced (`cb032865…`); `pnpm lint` exit 0; 43 files / 851 tests; new spec 4/4; 5 builds × 5/5; contract-check 6/0/0. The one unbacked user-facing claim is docked under 一致性 to avoid double counting. |
| 安全回滚 | 10 / 10 | Delta is patcher text, a `.d.ts` module name, an anchor JSON, tests and docs; no credential surface, no `del/`/profile/app write, worktree clean before and after every replay; fail-closed gates unchanged (pristine hash gate, count==1, patch text face, data-set validator); rollback = previous anchor set + `del/` unchanged. |
| 可维护性 | 9 / 10 | `obsolete` kind documented in `applyAdaptationRule`/`HAND_ADAPTED_OPS` docblock (`:1021-1027`), patcher README, d.mts and d.ts comment; tests readable. Minus 1: obsolete rule has no positive witness (finding 2) and the basic rule string is not pinned by a test (finding 4). |

**Total: 24 + 20 + 19 + 15 + 10 + 9 = 97 / 100 — BELOW the 98 gate → rework once (≤2 rounds), then re-review.**

Hard-fail check: no fabricated evidence, no security violation, 正确性 24 ≥ 23, 安全回滚 10 ≥ 9, no failing test, no P0/P1, no OPEN leftover declared in this review. Not hard-failed; fails only the ≥98 aggregate gate.

## 6. Could not verify

- Real desktop app on 0.4.0-rc.1: app upgrade, `patcher patch` on the installed app, `verify-desktop 7/7`, real conversation. Per brief the app was not started; `progress.md` step 8 places these after merge.
- `pnpm test` verbatim (with `tsdown`): skipped to keep the read-only worktree clean (see §3 note); `tsc --noEmit` replayed via `pnpm lint`, tests replayed via `pnpm exec vitest run`.
- `reanchor --accept` re-execution: would write the anchor set / preadapt tree; not re-run. Anchor set validated by `face-on-build` loader on rc.1 (replay #10), by sha256 match, and by record-op/anchor counts against the extracts (replay #13).
- Runtime execution of the patched rc.1 pruner's `limitFor` inside the real `ToolResultPruner` (no opts caller on rc.1): verified statically against the extract plus the isolated object-contract test; not executed in a host process.

## 7. Missing points for the 3 points below 98

- −1 正确性: `kind: 'obsolete'` has no positive witness or version scope; a dead anchor on any future build is dropped as ADAPTED and auto-accepted (finding 2).
- −1 一致性: `README.md:80` / `README.zh.md:80` claim the plugin is verified on 0.4.0-rc.1 before step 8's real-device verification (finding 1); `patcher/README.md:82` anchor-set list missing `0.3.0-rc.4` and `0.4.0-rc.1` (finding 3).
- −1 可维护性 (same finding 2 counted once, plus finding 4): `tests/patcher-adapt-040rc1.spec.ts:47-56` does not pin the compaction-basic obsolete rule's `replaces` to the record anchor (finding 4).
