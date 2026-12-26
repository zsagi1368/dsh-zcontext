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

## Addendum — rework re-check (dc3840e)

Reviewer: independent reviewer subagent (not the author). Date: 2026-12-26.
Scope: rework delta `2b599f2..dc3840e`, pinned head `dc3840e2038e2696861af0bc8e0d1e8f6a87f006` in `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-040RC1`; plus the main-tree doc edits at `a5747d6` that the S1 claim points at.

### 1. Pin / delta / clean tree

- `git rev-parse HEAD` = `dc3840e2038e2696861af0bc8e0d1e8f6a87f006`, branch `feat/ZCTX-040RC1`; `git status --short` empty at start and after lint, spec, full vitest, 5× face-on-build and the adaptOps probe.
- `git diff --stat 2b599f2..dc3840e` = 4 files, +50/−18 (matches the brief): `patcher/README.md`, `patcher/zctx-patch.d.mts`, `patcher/zctx-patch.mjs`, `tests/patcher-adapt-040rc1.spec.ts`.
- Main merger `2c308ce8a07747c203a92ec7187876d3609f352f`: parents `a5747d6` + `dc3840e`; `git diff --numstat dc3840e 2c308ce` shows the merge carries only the main-side doc/ledger edits (CHANGELOG 5/0, README.md 1/1, README.zh.md 1/1, governance/tasks files) — the branch delta itself is byte-identical to `dc3840e`.

### 2. S1–S4 verdicts

| # | Verdict | Replay behind it |
|---|---|---|
| S1 | FIXED | `git -C main show a5747d6 --stat` — README.md, README.zh.md, CHANGELOG.md among its 12 files; main HEAD `2c308ce` tree: `README.md:76` and `README.zh.md:76` now name `0.4.0-rc.1` (and `0.3.0-rc.5`) as machine-verified `7/7 on the real app`; `CHANGELOG.md:26` carries the "Verified on the real desktop app 0.4.0-rc.1" bullet; evidence `I:\Dev\ZCode\workbuddy\tasks\ZCTX-040RC1\evidence\040rc1-verify-desktop.txt` records `verify-desktop: 7/7 PASS` / `exit 0` and `contract-check: 7 check(s) — 0 FAIL, 0 WARN` / `exit 0` (shell 0.4.0-rc.1); backup `H:\AiAgent\zctx-backup\20261226-102602` exists. Caveat recorded, not a finding: the branch head `dc3840e` alone still carries the pre-fix wording at `README.md:76` (only `0.3.0-rc.5`) / `:80`; the merged tree `2c308ce` carries the corrected text, which is what ships. |
| S2 | FIXED | `patcher/zctx-patch.mjs:1049,1056-1058` obsolete rules carry `witness` (`summaryToolResultLimits`; `pruneContent(blocks, limits)` ×3); `zctx-patch.mjs:1106-1109` dead anchor + missing/empty/absent witness → `DRIFTED` (fail-closed; `countOccurrences` at `:1556` returns 0 for an empty needle), witness present → `OBSOLETE`; `zctx-patch.d.mts:704-708` documents and adds `witness?: string`; `patcher/README.md:220-224` documents the rule. Replays: spec 5/5; adaptOps probe on `del/20261226-040rc1-extract/` — basic faces `["OBSOLETE","ALIVE"]` (witness count 25) ops JSON-equal to anchor set (1 op); pruner faces `["OBSOLETE","OBSOLETE","OBSOLETE","ALIVE"×5]` (witness count 1) ops JSON-equal to anchor set (5 ops); negative probes: rule with `witness: undefined` and with `witness: "not-present-xyz"` → `drifted=true`, faces `["DRIFTED","ALIVE"]`. |
| S3 | FIXED | `patcher/README.md:82` version-gate list = `0.2.2-rc.5`、`0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-rc.1` = `ls patcher/anchors/` (4 files); `patcher/README.md:256-257` face-on-build list now includes `0.3.0-rc.4` (0.2.2-rc.3, 0.2.2-rc.5, 0.3.0-rc.4, 0.3.0-rc.5, 0.4.0-rc.1 — all five replayed 5/5 / 0 FAIL); obsolete bullet documents the witness rule (`:220-224`). |
| S4 | FIXED | `tests/patcher-adapt-040rc1.spec.ts:56-71`: asserts `basicObsolete[0].witness === 'summaryToolResultLimits'`, `basicObsolete[0].replaces === basicRecord.ops[0].anchor` (record op 0), pruner witnesses all `'pruneContent(blocks, limits)'`, pruner anchors = record ops 0–2; new fail-closed test at `:41-48` (no-witness and wrong-witness → `DRIFTED`, `drifted=true`). Spec replay 5/5 passed, exit 0. |

### 3. New findings

none (`[blocker]`: 0, `[suggestion]`: 0). No failing replay in this round.

### 4. Replays run (all from the worktree, read-only)

| # | Command | Result |
|---|---|---|
| 1 | `git rev-parse HEAD && git status --short && git branch --show-current` | `dc3840e…`, empty, `feat/ZCTX-040RC1` — exit 0 |
| 2 | `git diff 2b599f2..dc3840e` (+ `--stat`) | 4 files, +50/−18 — exit 0 |
| 3 | `pnpm lint` (`tsc --noEmit`) | exit 0, no diagnostics (Corepack packageManager notice only; tree stayed clean) |
| 4 | `pnpm exec vitest run tests/patcher-adapt-040rc1.spec.ts` | exit 0 — 1 file / **5 tests passed** |
| 5 | `pnpm exec vitest run` | exit 0 — **43 files / 852 tests passed** |
| 6 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-110448/app.asar` | exit 0 — 0.2.2-rc.3, in-code, 5 targets 0 FAIL |
| 7 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-211137/app.asar` | exit 0 — 0.2.2-rc.5, anchor set data, 5 targets 0 FAIL |
| 8 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261225-102340/app.asar` | exit 0 — 0.3.0-rc.5, anchor set data, 5 targets 0 FAIL |
| 9 | `node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.3.0-rc.4/app/resources/app.asar"` | exit 0 — 0.3.0-rc.4, anchor set data, 5 targets 0 FAIL |
| 10 | `node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.4.0-rc.1/app/resources/app.asar"` | exit 0 — 0.4.0-rc.1, anchor set data, 5 targets 0 FAIL (pristines `d4138071d53f`, `cdaa75fcde86`, `4fd9e351238c`, `00b58e6a3613`, `6123fc8414aa`) |
| 11 | `node --input-type=module -e` adaptOps probe on `del/20261226-040rc1-extract/` | exit 0 — see S2 above (OBSOLETE only with witness; ops JSON-equal to `patcher/anchors/0.4.0-rc.1.json`; negative cases `DRIFTED`) |
| 12 | `git -C main show a5747d6 --stat`, `git diff --numstat dc3840e 2c308ce`, main-tree `README.md:76` / `README.zh.md:76` / `CHANGELOG.md:26`, evidence file read | see S1 above |

### 5. Updated scorecard

| Dimension | Score | Evidence |
|---|---:|---|
| 正确性 | 25 / 25 | Replays #3–#11 all pass; witness guard fail-closed at `zctx-patch.mjs:1106-1109`, `countOccurrences` `:1556`; probe: OBSOLETE only with witness, ops JSON-equal to anchor set on both rc.1 targets, negative witnesses → DRIFTED; rule-table anchors match record ops 0 / 0–2 (`tests/patcher-adapt-040rc1.spec.ts:56-71`). Round-1 fail-open defect gone. |
| 完整性 | 20 / 20 | All four round-1 findings addressed: S1 main docs + evidence (`a5747d6`), S2 witness + tests (`zctx-patch.mjs:1049,1056-1058,1106-1109`; d.mts `:704-708`; README `:220-224`), S3 lists (`patcher/README.md:82,257`), S4 pin (`spec:56-71`); plus the new fail-closed test (`spec:41-48`). |
| 一致性 | 20 / 20 | Main tree `2c308ce`: `README.md:76`, `README.zh.md:76`, `CHANGELOG.md:26` agree with `evidence/040rc1-verify-desktop.txt` (7/7 + 7/0/0) and progress step 12; `patcher/README.md:82` list = `patcher/anchors/` (4 files); code ↔ d.mts ↔ patcher README ↔ tests agree on `witness`. |
| 可验证性 | 15 / 15 | Every replay ran in this session with exit code and captured output; spec 5/5, full suite 43 files / 852 tests; 5 builds × 5/5; probe reproducible from `del/20261226-040rc1-extract/` + `patcher/anchors/0.4.0-rc.1.json`; evidence file verified to contain `verify-desktop: 7/7 PASS` and `contract-check: 7 check(s) — 0 FAIL, 0 WARN`. |
| 安全回滚 | 10 / 10 | Delta confined to patcher text, a `.d.mts`, patcher README and tests; no credential surface, no `del/`/profile/app writes, worktree clean at start and after every replay; anchor-set hash gate and validators unchanged; the change itself tightens fail-open → fail-closed. |
| 可维护性 | 10 / 10 | Witness semantics documented in `zctx-patch.mjs:1024-1030,1045-1047`, `patcher/README.md:220-224`, `zctx-patch.d.mts:704-708`; commit message states the rationale; tests read as the spec for the rule table. |

**Total: 25 + 20 + 20 + 15 + 10 + 10 = 100 / 100 — PASS.**
Hard-fail check: no fabricated evidence; no security violation; 正确性 25 ≥ 23; 安全回滚 10 ≥ 9; no failing test; no P0/P1; no OPEN leftover declared in this addendum.

### 6. Could not verify

- `pnpm test` verbatim (with `tsdown`): skipped per brief to keep the read-only worktree clean; lint replayed via `pnpm lint` (`tsc --noEmit`) and tests via `pnpm exec vitest run` (same 43/852).
- Real desktop app / `verify-desktop` re-execution on 0.4.0-rc.1: app not started per brief; relied on `evidence/040rc1-verify-desktop.txt` (7/7 PASS, contract-check 7/0/0) — read, not re-run; plausibility cross-checked against progress steps 11–13 and main commit `a5747d6`.
- `reanchor --accept` re-execution: would write preadapt/anchor files; not re-run. Anchor-set equality checked statically by the adaptOps probe (ops JSON-equal) and by the `face-on-build` loader on rc.1 (replay #10).
- Branch head `dc3840e` alone vs merged main `2c308ce`: S1's README wording differs by design (doc fix lives in `a5747d6`, a main-side ancestor of the merge); the shipped merged tree was checked, the branch head alone was not asked to carry it.
