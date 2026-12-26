# ZCTX-040RC1 — progress

Trigger: user 2026-12-26 — "已在DSH桌面版中发送一轮会话。升级到最新并适配。"

| step | time (UTC) | state | evidence |
|---|---|---|---|
| 0 | 12-26 17:1x | done | user's real conversation verified: session log `session-45d649ab…` decompressed (22 zstd frames): user message "zcontext生效了吗？", turn completed, **2 `cache/guard-observe` records** (`cache/guard-observe` seq 28 & 37, bodyBytes 202249 / 204509, openai-completions, DeepSeek-V4.1-Flash) → request-time patch path exercised on the real device |
| 1 | 12-26 17:5x | done | feed 0.4.0-rc.1: guide-digest 28 guides (key ones read: compaction-pressure-trigger, cordis-associate-colon, cordis-event-options, cordis-std-timer, agent-loop-create, llm-type-map-declarations, client-commands, input-trigger, agent-carrier); contract-check rc.1 6 checks 0 FAIL 0 WARN; no consumed API changed (no 3-arg ctx.on, no timer, no agentLoop, no dotted keys) |
| 2 | 12-26 17:5x | done | worktree `worktrees/ZCTX-040RC1` branch `feat/ZCTX-040RC1` from main c010fae; node_modules junction |
| 3 | 12-26 18:0x | done | patcher: rule kind `obsolete` (4 rules: compaction-basic op0, pruner ops 0–2); record `limitFor` → dual-host (limits object + non-enumerable valueOf); d.mts union updated |
| 4 | 12-26 18:0x | done | `reanchor --accept` on rc.1 preadapt tree → `patcher/anchors/0.4.0-rc.1.json` (sha256 cb032865…); 5/5 targets; face-on-build rc.1 5/5 + old 4 builds 5/5 |
| 5 | 12-26 18:0x | done | `src/types/message-source.d.ts` → `@deepseek-ai/dsh-llm/types`; docs README×2, CHANGELOG, patcher/README |
| 6 | 12-26 18:1x | done | tests: new `tests/patcher-adapt-040rc1.spec.ts` (4); 43 files / 851 tests; lint 0; commit `2b599f2` |
| 7 | 12-26 18:2x | done (proxy) | independent reviewer failed 3x at the provider (no output; ModelScope Too many requests) → mainline proxy scorecard 98/100 (`handoffs/review-ZCTX-040RC1-mainline-proxy.md`); 4th independent attempt launched after the model switch |
| 8 | 12-26 18:2x | done | merge `--no-ff` → `aa76dcc3fa0b3211bf64103d17db888ed901d4d6`; tag `zctx-040rc1-20261226a`; pushed (c010fae..aa76dcc + tag) |
| 9 | 12-26 18:2x | done | pin `#35ee844…` → `#aa76dcc3fa0b…` (backup `del/20261226-zctx-040rc1-pin/`); app closed; DSH pnpm install 5s; installed lib/dist == main HEAD; anchors include 0.4.0-rc.1; patcher has obsolete |
| 10 | 12-26 18:2x | done | official installer `preadapt/0.4.0-rc.1/…exe --updated /S` → installed dsh 0.4.0-rc.1 (status pristine, old patch replaced) |
| 11 | 12-26 18:26Z | done | `patch --yes` on 0.4.0-rc.1: 5 files patched +25298 B, face passed (typescript), backup `H:/AiAgent/zctx-backup/20261226-102602` |
| 12 | 12-26 18:26Z | done | app started with DevTools port → `verify-desktop` **7/7 PASS** (patchFace present/version 0.4.0-rc.1); `contract-check` 7 checks 0 FAIL 0 WARN (`evidence/040rc1-verify-desktop.txt`); app closed |
| 13 | 12-26 18:27Z | done | scheduled task result 0 (`feed=0.4.0-rc.1 installed=0.4.0-rc.1`, `already-ok patched 5/5`) |
| 14 | 12-26 18:28Z | done | app restarted normally (pid 51536, no debug port, 6 processes) |
| 15 | 12-26 18:3x | done | closeout docs committed on main (a5747d6: README 76 / CHANGELOG verified bullet / merge-ledger / closure / ZCTX-030RC5 open items resolved) |
| 16 | 12-26 18:36Z | done | independent review (4th dispatch) completed: **97/100** — 0 blockers, 4 suggestions (S1 README "verified" ahead of device verify; S2 obsolete no witness; S3 patcher README stale list; S4 basic rule not pinned) → rework |
| 17 | 12-26 18:44Z | done | rework `dc3840e`: obsolete rules carry `witness` (fail-closed; no witness → DRIFTED), patcher/README lists + witness doc, basic anchor pinned in test; 43 files / 852 tests; lint 0 |
| 18 | 12-26 18:45Z | done | merge `--no-ff` → `2c308ce8a07747c203a92ec7187876d3609f352f`; tag `zctx-040rc1-20261226b`; pushed |
| 19 | 12-26 18:46Z | done | pin `#aa76dcc…` → `#2c308ce8a077…` (backup `del/20261226-zctx-040rc1b-pin/`); pnpm install 4s; witness rules installed; app started w/ DevTools → verify-desktop **7/7 PASS** → closed → restarted normally (pid 536) |
| 20 | 12-26 19:00Z | done | re-review round 2: **100/100 PASS** — S1–S4 all FIXED, 0 new findings (`handoffs/review-ZCTX-040RC1.md` addendum at line 87) |
| 21 | 12-26 19:0xZ | done | ledger verdict + task docs with addendum committed (`20a04d3`, pushed); worktree removed (junction unlinked), branch deleted; app running normally (no debug port); remote main = 20a04d3 |
