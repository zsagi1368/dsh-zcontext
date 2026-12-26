# Review round 2 brief — ZCTX-040RC1 rework re-check

You are the independent reviewer (not the author) for the **rework re-check** of block ZCTX-040RC1.
Round 1 (`I:\Dev\ZCode\workbuddy\tasks\ZCTX-040RC1\handoffs\review-ZCTX-040RC1.md`, pinned head
`2b599f2`) scored 97/100 with 4 suggestions and required one rework. The rework is committed; this
re-check covers ONLY the rework delta and the 4 findings.

## Where

- Worktree (READ ONLY — write nothing there; `git status --short` must stay empty):
  `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-040RC1`
- Pinned head: `dc3840e2038e2696861af0bc8e0d1e8f6a87f006` (branch `feat/ZCTX-040RC1`, merger into
  main = `2c308ce8a07747c203a92ec7187876d3609f352f`). Check first and last.
- Rework delta: `git diff 2b599f2..dc3840e` — 4 files, +50/−18:
  `patcher/zctx-patch.mjs`, `patcher/zctx-patch.d.mts`, `patcher/README.md`,
  `tests/patcher-adapt-040rc1.spec.ts`.

## The 4 round-1 findings and what the rework claims

| # | Round-1 finding | Rework claim |
|---|---|---|
| S1 | `README.md:80` / `README.zh.md:80` claimed "verified on 0.4.0-rc.1" ahead of real-device verification | after the first merge the desktop app WAS upgraded to 0.4.0-rc.1 and verified: `verify-desktop` 7/7 + `contract-check` 7/0/0 — see `I:\Dev\ZCode\workbuddy\tasks\ZCTX-040RC1\evidence\040rc1-verify-desktop.txt`; README.md:76 / README.zh.md:76 now name 0.4.0-rc.1 and CHANGELOG has a "Verified on the real desktop app 0.4.0-rc.1" bullet — those three edits are on main commit `a5747d6`, not in the branch delta (check them with `git -C G:/000Github/zDSH/zDSH-plugins/dsh-zcontext show a5747d6 --stat` or read the files in the main tree) |
| S2 | `kind: 'obsolete'` fired on any dead anchor with no positive witness (fail-open) | obsolete rules now carry `witness`; the obsolete branch in `adaptOps` requires `countOccurrences(text, witness) > 0` — otherwise the face stays `DRIFTED`. Witnesses: `summaryToolResultLimits` (compaction-basic), `pruneContent(blocks, limits)` (pruner). Tests: witness present → OBSOLETE; no witness / wrong witness → DRIFTED |
| S3 | `patcher/README.md:82` anchor-set list stale (missing rc.4, rc.1) | list now `0.2.2-rc.5`、`0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-rc.1`; face-on-build list adds 0.3.0-rc.4; obsolete bullet documents the witness rule |
| S4 | test 3 did not pin the compaction-basic obsolete `replaces` to record op 0 | rule-table test now asserts `replaces === basicRecord.ops[0].anchor` and the witness for basic |

## Replays you may run (worktree read-only; do NOT start the desktop app; no model conversation)

```
git rev-parse HEAD && git status --short
git diff 2b599f2..dc3840e
pnpm lint
pnpm exec vitest run                 # expect 43 files / 852 tests; do NOT run `pnpm test` (tsdown rewrites tracked lib/dist)
pnpm exec vitest run tests/patcher-adapt-040rc1.spec.ts   # expect 5 tests
node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-110448/app.asar
node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-211137/app.asar
node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261225-102340/app.asar
node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.3.0-rc.4/app/resources/app.asar"
node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.4.0-rc.1/app/resources/app.asar"
```

Optional probe (read-only): with `node --input-type=module`, call `adaptOps` from the worktree
patcher on the rc.1 extracts (`G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\del\20261226-040rc1-extract\`)
with `HAND_ADAPTED_OPS[target]` and confirm: faces contain OBSOLETE only with the witness, and the
resulting `ops` are JSON-equal to the `ops` in `patcher/anchors/0.4.0-rc.1.json`;

## Output

Append a short section `## Addendum — rework re-check (dc3840e)` to
`I:\Dev\ZCode\workbuddy\tasks\ZCTX-040RC1\handoffs\review-ZCTX-040RC1.md` with:
1. S1–S4 verdicts (FIXED / PARTIAL / NOT FIXED) and the replay behind each;
2. any new finding, graded `[blocker]` / `[suggestion]` (file:line + failing replay), or "none";
3. the updated six-dimension scorecard (正确性 25 · 完整性 20 · 一致性 20 · 可验证性 15 · 安全回滚 10 · 可维护性 10), total, hard-fail check;
4. could not verify.

Reply with: S1–S4 verdicts, the six scores, the total, and the report path.
