# ZCTX-HARDEN — progress (follow-up wave after ZCTX-030RC5)

Trigger: user 2026-12-26 — "跟 billion-context 冲突我已经关了，肯定用我们自己的啊…其他事情你研究个推荐就实施。"

| step | time (UTC) | state | evidence |
|---|---|---|---|
| 1 | 12-26 08:4x | done | worktree `worktrees/ZCTX-HARDEN` + branch `feat/ZCTX-HARDEN` from main 331e75c; node_modules junction to main |
| 2 | 12-26 08:4x | done | backup `del/20261226-zctx-harden/` (9 files pre-edit, SHA256SUMS, RESTORE pending) |
| 3 | 12-26 08:45 | done | DNS-rebinding guard: `isLoopbackHost`; `authorizeRequest`/`authorizeWrite` token-less arms require loopback Host; `detail` gains `loopback-host=`; tests (mockReq default host; DNS-rebinding cases; route-level 403) |
| 4 | 12-26 08:47 | done | 7z pin: `managedSevenZipPath()` + `locateSevenZip` managed path; `tests/patcher-sevenzip.spec.ts` 4 tests; 7z.exe+7z.dll+License.txt copied to `%LOCALAPPDATA%/zctx-patch/bin` (sha256 af982eb3…/2c7da39e…) |
| 5 | 12-26 08:48 | done | rc.4 anchor set landed: `patcher/anchors/0.3.0-rc.4.json` sha256 a3d6c1b7…; files segment == rc.5; face-on-build 5/5 on rc.4 app.asar |
| 6 | 12-26 08:49 | done | docs: README×2 (Authorization + Security), CHANGELOG, patcher/README |
| 7 | 12-26 08:50 | done | `pnpm test` 42 files / 847 tests, lint 0; commit `599af0f`; worktree clean |
| 8 | 12-26 08:51 | done | profile backup `del/20261226-zctx-harden/profile-before-harden` (336 files); staging deploy; lib/index.js 1d90b022…, dist/client.cjs (CRLF variant) |
| 9 | 12-26 08:52 | done | app started with DevTools port; `verify-desktop` 7/7 PASS (configWrite 200 — proves the shell-forwarded Host is loopback); app closed |
| 10 | 12-26 08:53 | done | scheduled task run: saw NEW official **0.4.0-rc.1**, preadapted it (download ok, extract ok), reanchor refused 2/5 DRIFTED → preadapt-failed; `already-ok patched 5/5`; LastTaskResult 0. 7z logged as …TRAE path-lookup VOLATILE (main tree patcher is pre-harden — harden not merged yet). guide-digest: 28 guides newer than 0.3.0-rc.5 |
| 11 | 12-26 16:54Z | done | app restarted normally (no debug port) |
| 12 | 12-26 17:1xZ | done | independent review: **99/100 PASS**, 0 blockers, 1 suggestion S1 (stale 7z comment/miss message). First reviewer launch failed (no output) → relaunched → report `handoffs/review-ZCTX-HARDEN.md`. Mimosa deep scan done: scanId scan-2026-12-26T16-55-48.203Z-c8b8d73f9ab7, seal sha256:7782735f…, completeness partial / inconclusive (evidence/mimosa-scan-summary.txt) |
| 12b | 12-26 17:11Z | done | S1 fixed: commit `71f4bfa` (patcher/zctx-patch.mjs comment + miss reason/guidance; test asserts the message names app-managed copy); lint 0; 7z spec 4/4; worktree clean |
| 13 | 12-26 17:1xZ | done | reviewer addendum: S1 FIXED on 71f4bfa → **100/100 PASS** |
| 14 | 12-26 17:1xZ | done | merge `--no-ff` → `35ee8446ac28967b3efef765a5bf9244cdb4f0f6`; tag `zctx-harden-20261226a`; pushed `https://GitHub.com/zsagi1368/dsh-zcontext.git` (331e75c..35ee844 + tag) |
| 15 | 12-26 17:1xZ | done | profile pin `#9db599f…` → `#35ee8446ac28…` (backup `del/20261226-zctx-harden-pin/`); app closed; DSH pnpm install 12.7s exit 0; installed lib/index.js `1d90b022…` == HEAD, dist/client.cjs `3ed8d3c2…`, patcher has managedSevenZipPath, anchors include rc.4 |
| 16 | 12-26 17:1xZ | done | app started with DevTools port → final `verify-desktop` 7/7 + `contract-check` 7/0/0 (`evidence/harden-final-verify.txt`); app closed |
| 17 | 12-26 17:17Z | done | scheduled task run with harden main-tree patcher: LastTaskResult 0; log `7z at C:\Users\ZS\AppData\Local\zctx-patch\bin\7z.exe (source: app-managed)`; preadapt 0.4.0-rc.1 refused 2/5 DRIFTED; `already-ok 5/5` |
| 18 | 12-26 17:1xZ | done | app restarted normally (pid 38772, no debug port, 6 processes; 9333 → 000) |
| 19 | 12-26 17:2xZ | done | repo `tasks/ZCTX-HARDEN/` + `governance/merge-ledger.md` ZCTX-HARDEN section committed and pushed; lessons/RSI/memory updated; worktree removed, branch deleted |

Note: 0.4.0-rc.1 is a NEW official release discovered by this wave's scheduled-task run (28 guides since 0.3.0-rc.5). Not part of this wave; reported to the user (recommend: run the upgrade/flow for it next).
