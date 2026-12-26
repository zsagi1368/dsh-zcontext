# Review — ZCTX-030RC5, round 3 (final rework round)

Independent reviewer (not the author). Round 1 = 88/100, round 2 = 91/100. This is a fresh review of the
rework delta, by replay. Nothing in the worktree, `del/`, the profile or the app was written by this
review (the only files created are this report and three replay logs under
`I:/Dev/ZCode/workbuddy/tasks/ZCTX-030RC5/evidence/review3-*`, disclosed in section 6).

## 1. Pinned head, delta, clean tree

- `git rev-parse HEAD` before first replay and after the last replay:
  `c7d153454b4a0928842aadb24b1fe4378c9d3d6b` — branch `feat/ZCTX-030RC5`, matches the pinned head.
- `git status --short` empty before the first replay, after `pnpm lint`, after `pnpm test` (which runs
  `tsdown` and rebuilds `lib/` and `dist/`), after `face-on-build` x3, `contract-check`, the probes,
  `verify-desktop`, and at the end. No untracked files.
- Delta `git diff --stat 2c801c4..c7d1534`: 1 commit (`c7d1534`), 12 files, +280/-46 — under the
  600-line limit, reviewed whole. Files: `patcher/zctx-patch.mjs` (71 lines changed), `tsdown.config.ts`,
  `patcher/zctx-patch.d.mts`, `patcher/README.md`, `README.md`, `README.zh.md`, `CHANGELOG.md`,
  `dist/client.cjs`, `tests/client-react-shape.spec.ts`, `tests/patcher-adapt.spec.ts`,
  `tests/patcher-collector-types.spec.ts` (new, 79 lines), `tests/patcher-multifile.spec.ts`.
- The installed profile build equals the rebuilt worktree: `lib/index.js` and `dist/client.cjs`
  sha256 identical in `C:/Users/ZS/.dsh/profiles/desktop/node_modules/dsh-zcontext` and the
  worktree (`diff -rq` on `lib/` and `dist/` empty), so `verify-desktop` tested this commit's build.

## 2. Dispositions of the round-2 findings (verified by replay)

| Item | Verdict | Replay run |
|---|---|---|
| N1 [blocker] re-export counted as a local binding | FIXED | AST probe, collector probe, `vitest run` on the new tests, type-check test with control, `face-on-build` x3 |
| N3 [suggestion] in-function hunks counted as module-scope declared names | FIXED | `patchTextFace` probe (in-function vs column-0), new test, op-scope probe on 3 real builds, `face-on-build` x3 |
| N4 [suggestion] patch-time collector not surfaced | FIXED | `tests/patcher-multifile.spec.ts:276-283` in the full run and in the targeted run; code read of `patchAsar` |
| N2 [suggestion] sync marker hashed the entry only | FIXED | digest recomputation probe (marker == recomputed, i18n extra line changes it), `clientSourceDigest()` import, targeted test |
| N5 [suggestion] no probe caveat at README:76 | FIXED | direct read of both READMEs:76 + `:302`/`:305`, `upgrade/README.md:85-91` |

### N1 — FIXED

Fix is at `patcher/zctx-patch.mjs:796-806`: the export branch is `if (statement.moduleSpecifier !== undefined
|| statement.isTypeOnly || clause === undefined || !ts.isNamedExports(clause)) continue` then
`for (const element of clause.elements) if (!element.isTypeOnly) names.add(...)`.
Comment corrected at `:746-747` and `:797-803`; README sentence corrected at `patcher/README.md:239-245`.

Replayed:
- `node I:/Dev/ZCode/workbuddy/tasks/_zctx_ts_ast_probe.mjs <worktree>` — typescript 5.9.3; every
  `ExportDeclaration` has `module*` own key only `moduleSpecifier`; `moduleSource` is `undefined` on all
  rows; `isTypeOnly` true on `export type { T } from "y";`; elements `type T<-self,x<-self`,
  `default<-x`, `(none)` for `export *` / `export * as ns`, and `alias<-local` for `export { local as alias }`.
- Inline collector replay (`node --input-type=module -e`, importing the worktree patcher; collector
  reported `typescript`):
  - `export { x } from "y";` → exact `[]`, heuristic `[]`
  - `export type { T } from "y";` → `[]` / `[]`
  - `export { type T, x } from "y";` → `[]` / `[]`
  - `export { x as default } from "y";` → `[]` / `[]`
  - `export * from "y";` and `export * as ns from "y";` → `[]`
  - `export { local as alias };` → `["local"]` / `["local"]`
  - `const local = 1;\nexport { type local as Shape, local };` → `["local"]` (Shape skipped)
  - `export type { local as Other };` → `[]`
- Tests: `tests/patcher-adapt.spec.ts:108-123` (four re-export forms for both collectors + star forms),
  `:125-130` (type-only element), `:161-171` (re-export-only build: `patchFile` refuses with
  `dependency-missing: SessionLogOffset`; `adapt` still adds the import; patched text `ok: true`).
  Targeted run: `patcher-adapt.spec.ts` 18/18 passed.
- Type-check: `node .../_zctx_collector_typecheck_probe.mjs <worktree>` → "typescript 5.9.3 — program 88
  files", "diagnostics in the collector: 0". `tests/patcher-collector-types.spec.ts` 2/2 passed, including
  the control "the check bites" which substitutes `moduleSource` and gets
  `TS2339: Property 'moduleSource' does not exist on type 'ExportDeclaration'.` (note: the probe's own
  `--debug` lever prints TS2304 instead — it appends `ts.*` at top level where `ts` is out of scope — but
  the spec's control is the working lever and it passes).
- `face-on-build` 5/5 (collector: typescript) on all three real builds (section 4).

### N3 — FIXED

Fix is at `patcher/zctx-patch.mjs:972-994` (`declaresAtModuleScope`) and `:1000-1016` (`patchTextFace`):
only an op whose match begins at column 0 (and whose anchor does not start with whitespace) contributes
declared names; an anchor not found returns true (fail-closed). Documented at `patcher/README.md:242-245`.

Replayed (inline probe on the worktree patcher, collector `typescript`):
- exact collector still sees `guardSink` in the in-function replacement: `true`
- `patchTextFace` on the op with anchor `\treturn info;` (match begins right after newline, anchor carries
  a tab) → `[]`
- same replacement at column 0 (anchor `function run(info) {`) → `[{"kind":"name-collision","name":"guardSink"}]`
- mid-line anchor (`run(info) {`) → `[]`
- anchor not found → `[{"kind":"name-collision","name":"guardSink"}]` (fail-closed)
- `tests/patcher-adapt.spec.ts:173-186` passes (same four assertions).
- Op-scope probe rerun on the three real asars
  (`node .../_zctx_op_scope_probe.mjs <worktree> <3 apps>`), output byte-identical to the author's
  `evidence/op-scope-three-builds.txt` (`diff` after CR strip: empty). Every op that declares names sits at
  column 0 in its landed set (llm-pi-ai op7, agent-loop op3, session op2, pruner op8, and the rc.5
  agent-loop op4 declaring `SessionLogOffset`); the nested ops that declare something (llm-pi-ai op5
  column 4 `{guardSink}`; pruner op5 column 3 `{declared}`) are now skipped; the only unindented line of a
  nested op is the pruner's class-closing brace (op7 column 3, `fragment-declares={}`).
- `face-on-build` 5/5 on all three real builds (the previous false-refusal risk is closed on the real bytes).

### N4 — FIXED

`patcher/zctx-patch.mjs:2462-2482`: `collectors` set, `report.bindingCollectors = [...collectors]`,
`anchor patch` step detail `N files patched, +B B total, patch text face passed (binding collector: <c|n/a>)`.
Type added at `patcher/zctx-patch.d.mts:194-195` (`bindingCollectors?: readonly BindingCollector[]`, with
`BindingCollector` at `:690`). Documented at `patcher/README.md:246-250` (includes the hash-gate argument).

Replayed: `tests/patcher-multifile.spec.ts:276-283` asserts `result.bindingCollectors` equals
`[topLevelBindingsDetailed('var a = 1;').collector]` and the step detail contains
`patch text face passed (binding collector: typescript)`; passes in the full run (841) and in the
targeted run (`patcher-multifile.spec.ts` 19/19). `patchFile` returns `collector` at `:1690-1701`.
Residual I could not replay: the literal `heuristic` branch of that step line inside a compiler-free
installed plugin (the profile's `patcher/` folder is an older copy — the staging deploy copies
`lib/`, `dist/`, `src/` only); the branch is the same expression with the other `BindingCollector` value.

### N2 — FIXED

`tsdown.config.ts:30-55`: `CLIENT_SOURCE`, `LOCAL_IMPORT`, `clientSourceClosure()` (recursive, cycle-safe,
throws on an unresolvable local import), `clientSourceDigest()` (sorted files, path + LF-normalized content,
sha256); banner at `:92` writes the digest on line 2 and the file list on line 3. Test
`tests/client-react-shape.spec.ts:142-158` imports `clientSourceDigest` from `../tsdown.config` (the same
function), reads bundle lines 2 and 3, asserts `src/ui/i18n.ts` is in the closure and both lines match.
CHANGELOG reworded at `CHANGELOG.md:58-64`.

Replayed:
- Bundle lines: `// zctx-client-source-sha256: 493bc85518c7be7f74668412293590c2dd82a2f1d22d7ae477fb2b8d31a09455`,
  `// zctx-client-source-files: src/client/index.ts src/ui/i18n.ts`.
- Independent recomputation over `src/client/index.ts` + `src/ui/i18n.ts` (`path\ncontent\n`, sorted) equals
  line 2; adding one comment line to the i18n content gives `7e9738c1…`, different.
- `import { clientSourceDigest } from 'file:///.../tsdown.config.ts'` → `{"sha256":"493bc855…","files":["src/client/index.ts","src/ui/i18n.ts"]}`.
- Bundle local-module blocks are exactly `// src/ui/i18n.ts` (line 6) and `// src/client/index.ts`
  (line 298) — the closure equals the bundled local modules. `src/ui/i18n.ts` has no local imports.
- `pnpm test` (runs `tsdown`) left `git status --short` empty → rebuilt bundle equals the committed one.
- Author's `n2-i18n-only-change-fails-the-suite.txt` records the real edited-file run failing with exit 1;
  I did not edit the file (worktree read-only) but recomputed the digest change and read the test assertion.

### N5 — FIXED

- `README.md:76`: adds "Those probes send no model request: a real conversation is not part of them, so the
  request-time path of the optional patch is not verified by them (see *Known limits* in `upgrade/README.md`)."
- `README.zh.md:76`: mirrored clause.
- `upgrade/README.md:85` "## Known limits on 0.3.0" exists, with the model-turn limit at `:90-92` — the
  pointer is not dangling.
- Owner named for the DNS-rebinding limit: `README.md:302` "Left as is in this release; whether to tighten
  the absent-`Origin` arm is an open decision for the repository owner (ZCTX-030RC5)."; `README.zh.md:305`
  carries the same.

## 3. New findings

None. No `[blocker]`, no `[suggestion]`. Two observations below the finding threshold, recorded so they are
not rediscovered: (a) `patcher/zctx-patch.d.mts:194` says `bindingCollectors` is "absent when no target
carries a face"; in code it is `[]` on a successful run with no face and absent on the refusal path — not
reachable in practice because `normalizeEntry` requires `targetPath` (`zctx-patch.mjs:1437`); (b)
`README.zh.md:76` names the `upgrade/README.md` section `已知限制` while the heading is
`Known limits on 0.3.0` (prose label, not a link).

## 4. Allowed replays run (exit codes, counts)

All from the worktree `G:/000Github/zDSH/zDSH-plugins/dsh-zcontext/worktrees/ZCTX-030RC5`, read-only.

| Replay | Result |
|---|---|
| `pnpm lint` | exit 0 (`tsc --noEmit`; corepack printed a packageManager notice, `git status --short` still empty) |
| `pnpm test` (`tsdown && vitest run`) | exit 0; Test Files 41 passed (41); Tests 841 passed (841); tree clean afterwards; log `I:/Dev/ZCode/workbuddy/tasks/ZCTX-030RC5/evidence/review3-test.log` |
| `npx vitest run tests/patcher-collector-types.spec.ts tests/patcher-adapt.spec.ts tests/patcher-multifile.spec.ts tests/client-react-shape.spec.ts` | exit 0; 4 files, 49 tests passed (2 + 18 + 19 + 10) |
| `npx vitest run tests/patcher-collector-types.spec.ts --reporter=verbose` | exit 0; both tests named (incl. "the check bites") |
| `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-110448/app.asar` | exit 0; dsh 0.2.2-rc.3; 5 target(s), 0 FAIL, each `collector: typescript` |
| `... 20261118-211137/app.asar` | exit 0; dsh 0.2.2-rc.5; 5 target(s), 0 FAIL |
| `... 20261225-102340/app.asar` | exit 0; dsh 0.3.0-rc.5; 5 target(s), 0 FAIL |
| `node upgrade/contract-check.mjs` | exit 0; 7 check(s), 0 FAIL, 0 WARN (installed app.asar 0.3.0-rc.5, 5/5 patched-exact, host registry lists=4) |
| `node upgrade/verify-desktop.mjs --port 9333` | exit 0; 7/7 PASS on the live app (left-menu entry 13000 ms, panel 424 chars, no client crash, snapshot 200, faceHealth active, patchFace present zctx-v0.3-base-1, configWrite no-op save 200, speech assets ready) |
| `node .../_zctx_ts_ast_probe.mjs <worktree>` | exit 0; typescript 5.9.3; `moduleSpecifier` present on every ExportDeclaration |
| `node .../_zctx_collector_typecheck_probe.mjs <worktree>` | exit 0; typescript 5.9.3, 88 files, diagnostics 0 |
| `node .../_zctx_op_scope_probe.mjs <worktree> <3 apps>` | exit 0; identical to `evidence/op-scope-three-builds.txt` (diff empty) |
| `node .../_zctx_evidence_round3.mjs <worktree> <installed app.asar> <del rc5 main.js>` | exit 0; body equals author's `round3-readonly-evidence.txt` (only header/footer differ); `lib/main.js` sha256 `70bd4320…a5ab` in both |
| `node scripts/assert-client-banner-handshake.mjs` | exit 0; "client banner handshake: all checks PASS" (5 checks) |
| `node --check dist/client.cjs` | exit 0 |
| inline `node --input-type=module -e` probes | N1 collector table, N3 face cases, N2 digest/closure — all as listed above |
| `sha256sum -c` backups | `20261225-zctx-030rc5-rework2/SHA256SUMS` (10) exit 0; `SHA256SUMS-2` (2) exit 0; `profile-before-rework2/SHA256SUMS` (290) exit 0; `20261225-zctx-030rc5-prechange/SHA256SUMS` (291 lines) exit 1 on exactly one line, `./SHA256SUMS` (recorded as the empty-file hash e3b0c442…; the other 290 files all OK) |

The `del/` extracts and the installed archive were read only; the profile's plugin `lib/`+`dist/` match the
rebuilt worktree; `del/20261225-asar-probe-extracts/rc5-app/main.js` equals the installed app.asar's
`lib/main.js`. Scheduled-task log `C:/Users/ZS/AppData/Local/zctx-patch/auto.console.log:302-306` read
directly: 2026-12-24T02:03:25Z reanchor-step for 0.3.0-rc.5 "anchor classification: refused — 2/5 target(s)
DRIFTED", then reanchor-refused.

## 5. Scorecard (fresh, same weights)

| Dimension | Score | Evidence |
|---|---:|---|
| 正确性 | 25 / 25 | N1 replayed: all six re-export/star forms → `[]` exact and heuristic; type-only elements/statements skipped; `export { local as alias }` → `local`; re-export-only build refused `dependency-missing: SessionLogOffset` and patched ok after `adapt` (`tests/patcher-adapt.spec.ts:108-130, 161-171`). N3 replayed: in-function hunk → `[]`, column-0 → `name-collision: guardSink`, mid-line → `[]`, missing anchor fail-closed; op-scope probe shows all declaration-bearing landed ops at column 0 (identical to author evidence). 841/841 tests, `face-on-build` 5/5 x3, `contract-check` 7/0/0, `verify-desktop` 7/7 live, banner handshake PASS, `node --check` PASS. No failing replay |
| 完整性 | 20 / 20 | All round-2 items closed: N1 guard+comment+README, N3 column rule+doc+residual, N4 step detail+`bindingCollectors` (`.mjs:2462-2482`, `.d.mts:194-195`, `tests/patcher-multifile.spec.ts:276-283`), N2 closure digest+file list+same-function test+CHANGELOG, N5 caveat both READMEs + owner named; collector type-check test with control (`tests/patcher-collector-types.spec.ts`, 2/2). Docs and tests are in the same delta |
| 一致性 | 20 / 20 | Code ↔ comments ↔ docs agree: `zctx-patch.mjs:746-747`, `:797-806`, `:972-994`, `patcher/README.md:239-245, 242-245, 246-250`, `CHANGELOG.md:39-46, 58-64`, `README.md:76, 302`, `README.zh.md:76, 305`, `upgrade/README.md:85-92`. READMEs' pointer section exists. Doc phrasing "export … from binds nothing" is now true for both collectors (replayed). No contradiction found in the delta |
| 可验证性 | 15 / 15 | Every claim I score was replayed by me: lint, 41/841 tests, targeted 49 tests, face-on-build x3 (exit 0), contract-check (exit 0), verify-desktop 7/7 live, four author probes, AST/typecheck/op-scope probes, digest recomputation + closure import, handshake + `node --check`, backup `sha256sum -c` (rework2 12 files, profile 290 files, prechange 290/290 real files), installed `lib/`/`dist/` hashes == rebuilt worktree, `del/` main.js == installed main.js, scheduled-task log lines read directly. Machine evidence no longer rests on unreplayable captures (verify-desktop re-run live) |
| 安全回滚 | 10 / 10 | No new security surface in the delta (docs/tests/patcher only). Backups verifiable and verified: rework2 `SHA256SUMS` 10 + `SHA256SUMS-2` 2, `profile-before-rework2` 290, prechange 290 (the 291st line is the self-listed `./SHA256SUMS` recorded as the empty-file hash; not tampering); `RESTORE.md` names each original path, hash and copy-back command. Round-2 B1/S8 verdicts stand (files not in delta). Known DNS-rebinding limit now has an owner and an explicit open-decision line (`README.md:302`, `README.zh.md:305`) |
| 可维护性 | 10 / 10 | The exact collector is now type-checked as written against the pinned compiler, with a failing control that reproduces N1 (`tests/patcher-collector-types.spec.ts:68-78`; probe: 0 diagnostics). The column-0 rule is a small pure function with its residual stated at the source (`:972-994`) and in `patcher/README.md:242-245`. Tests name the review IDs. Dual collector (exact + heuristic fallback) remains by necessity and its limits are listed at `heuristicTopLevelBindings` (`:862-870`). Only the doc nit in section 3(a) |

**Total: 100 / 100 — PASS.**

Hard-fail check: no fabricated evidence (every number above was produced by a command I ran, logs in
`evidence/review3-*`); no security-boundary violation in the delta; 正确性 25 ≥ 23; 安全回滚 10 ≥ 9; no
test failure; no P0/P1; no OPEN finding; no `del/` edit by this review or the delta.

## 6. Could not verify

- The literal `heuristic` branch of the `anchor patch` step string inside a compiler-free installed plugin
  (read in code; the profile's `patcher/` directory is an older Nov 18 copy — the staging deploy copies
  `lib/`, `dist/`, `src/` only — so the new patcher was not run there). The `typescript` branch is replayed.
- A real edited-source run of the N2 sync-marker test (worktree read-only; recomputed the digest with an
  extra i18n line instead and read the assertion that fails on it). The author's log records the real
  failing run at exit 1.
- The request-time patch path of the optional patch (no model conversation, by rule; now stated in
  `README.md:76` and `CHANGELOG.md`).
- A full Mimosa security scan (not claimed by the author; out of scope for this delta).
- Process note: I saved three replay logs under `I:/Dev/ZCode/workbuddy/tasks/ZCTX-030RC5/evidence/`
  (`review3-test.log`, `review3-op-scope.txt`, `review3-evidence.txt`) besides this report; nothing was
  written to the worktree, `del/`, the profile or the app.

## 7. Missing to reach 98

Not applicable — total is 100/100.
