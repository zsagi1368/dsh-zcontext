# Review — ZCTX-HARDEN (security-boundary follow-up wave)

- Reviewer: independent reviewer (not the author)
- Date: 2026-12-26 (local, PST); initial review 08:57–09:12 local on pinned head `599af0f`; S1 re-check 09:13–09:16 local on `71f4bfa`
- Scope: `git diff 331e75c..599af0f` in `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-HARDEN`; follow-up `git diff 599af0f..71f4bfa` (S1 fix only)
- Verdict: **PASS — 100/100** after S1 re-check, 0 blockers, 0 open suggestions (S1 raised on `599af0f`, fixed in `71f4bfa`, verified — see Addendum)

---

## 1. Pinned head, delta stat, tree state

- Worktree: `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-HARDEN` (nothing written there by this review except the build outputs that the allowed `pnpm test` replays themselves regenerate; content identical to HEAD — see tree state below).
- `git rev-parse HEAD` (first check, 08:57 local): `599af0f3b48646acc646b5920458fc6b1334bd42`; branch `feat/ZCTX-HARDEN`. Mid-review the author committed the S1 fix; head is now `71f4bfa71daddcfae4c627466463197a16eff709` (same branch), re-checked in the Addendum.
- `git diff --stat 331e75c..599af0f` = **12 files, +386 / −24** — matches the brief exactly:
  `CHANGELOG.md 21/0`, `README.md 2/2`, `README.zh.md 2/2`, `lib/index.js 35/2`, `lib/index.js.map 1/1`, `patcher/README.md 9/5`, `patcher/anchors/0.3.0-rc.4.json 131/0`, `patcher/zctx-patch.d.mts 5/1`, `patcher/zctx-patch.mjs 21/3`, `src/ui/auth.ts 38/3`, `tests/patcher-sevenzip.spec.ts 59/0`, `tests/zctx-ui.spec.ts 62/5`.
- **Tree state — not literally clean at review start on `599af0f`.** At 08:57 local (before any replay) `git status --short` showed four entries:
  ` M dist/client.cjs`, ` M lib/index.d.ts`, ` M lib/map-Dxcht3mD.js`, ` M lib/twins-CQIDe2rX.js` (file mtimes 08:57:21, i.e. before this review touched anything).
  Content check: `git diff` on them is empty and `git hash-object <path>` equals `git rev-parse HEAD:<path>` for every one
  (`dist/client.cjs` b72ddb67b2ae7fa8898732030e404d79475c70aa, `lib/index.d.ts` de499179b710f4db1a212bf5baff4dd32dcb1de6,
  `lib/map-Dxcht3mD.js` d81a1f8d6c8d2e853da3fc6ea18a79984caec150, `lib/twins-CQIDe2rX.js` 05016dd7aa0f24d49700b3ad9bbf6b09126c142a);
  `lib/index.js` (df999b18bf3fd0839b1bf4715e94408548d4ccab) and `lib/index.js.map` (ea672a4e0370a23e3839015bce395b745be71bd6) are clean.
  After replaying `pnpm test` (tsdown) the same four remain ` M` and every build output still hashes equal to HEAD (a fresh build reproduces the committed `lib/index.js` byte-for-byte).
  Conclusion: the tree is **content-clean**; the four `M` entries are EOL/stat-only (`core.autocrlf=true`; the build emits LF where checkout expects CRLF) and the tsdown replay itself reproduces them. On `71f4bfa` the tree was empty (`git status --short` → no output) before the replay and the same four entries reappeared after `pnpm test` (hashes still equal to HEAD). The merge gate should check `git diff` empty rather than requiring `git status --short` to be literally empty after a build.

---

## 2. Findings

**Blockers: 0. Suggestions: 1 raised on `599af0f` → FIXED in `71f4bfa` (verified, see Addendum). Open items: 0.**

### [suggestion] S1 — 7-Zip probe-order comment and not-found message still describe the pre-HARDEN order — **FIXED (71f4bfa)**

- Location (as raised): `patcher/zctx-patch.mjs:3784` — `// 5. Locate 7-Zip (explicit → standard → volatile PATH hit, flagged).`
  and `patcher/zctx-patch.mjs:3602-3603` —
  `reason: '7-Zip not found (standard install dirs and PATH lookup all missed)'`,
  `guidance: 'install 7-Zip into C:\\Program Files\\7-Zip (https://www.7-zip.org/), or pass --seven-zip <path to 7z.exe>'`.
- Problem: the implementation now probes the app-managed copy between the standard dirs and the PATH lookup (`patcher/zctx-patch.mjs:3593-3595`, `source: 'app-managed'`, `volatile: false`), as the doc comment at `:3562-3568` and `patcher/README.md:300-305` state. The preadapt flow's step comment and the user-facing miss `reason`/`guidance` were not updated, so a machine with no 7-Zip anywhere was never told about `%LOCALAPPDATA%\zctx-patch\bin\7z.exe`.
- Evidence: `git diff 331e75c..599af0f -- patcher/zctx-patch.mjs` touched `:3547-3605` but left `:3602-3603` (only shifted) and `:3784` unchanged.
- Disposition: **FIXED** — verified by replay on `71f4bfa` (`git diff 599af0f..71f4bfa`: `patcher/zctx-patch.mjs` 6 lines + `tests/patcher-sevenzip.spec.ts` 3 lines). Replays in Addendum: `pnpm lint` exit 0; `npx vitest run tests/patcher-sevenzip.spec.ts` 4/4 pass; `pnpm test` 42 files / 847 tests exit 0; not-found replay text and flow comment confirmed on disk.

No other blockers or suggestions.

---

## 3. Replays run on `599af0f` (actual exit codes and counts)

All from `G:\000Github\zDSH\zDSH-plugins\dsh-zcontext\worktrees\ZCTX-HARDEN`.

| # | Command | Result |
|---|---|---|
| 1 | `pnpm lint` | `tsc --noEmit`, **exit 0**, no output |
| 2 | `pnpm test` | **exit 0**; `tsdown` build complete (CJS dist/client.cjs 32.72 kB; ESM lib/index.js 402.49 kB, lib/index.js.map, lib/index.d.ts 153.56 kB, map/twins chunks); `Test Files 42 passed (42)`, `Tests 847 passed (847)`, duration 3.07 s — matches the brief (42/847) and evidence log |
| 3 | `node scripts/assert-client-banner-handshake.mjs` (read-only; the "banner handshake" named in checkpoint.json) | **exit 0**, 5/5 `PASS`: bundle.node-check-syntax, handshake.banner-single-arg-factory, handshake.banner-id-matches-package-name ("dsh-zcontext"), handshake.footer-two-braces-factory-and-load, handshake.no-three-arg-factory |
| 4 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-110448/app.asar` | **exit 0**, `[app] ... dsh 0.2.2-rc.3, anchor set in-code`; 5 target(s) — 0 FAIL |
| 5 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261118-211137/app.asar` | **exit 0**, `dsh 0.2.2-rc.5, anchor set data`; 5 target(s) — 0 FAIL |
| 6 | `node upgrade/face-on-build.mjs --asar H:/AiAgent/zctx-backup/20261225-102340/app.asar` | **exit 0**, `dsh 0.3.0-rc.5, anchor set data`; 5 target(s) — 0 FAIL |
| 7 | `node upgrade/face-on-build.mjs --asar "C:/Users/ZS/AppData/Local/zctx-patch/preadapt/0.3.0-rc.4/app/resources/app.asar"` | **exit 0**, `dsh 0.3.0-rc.4, anchor set data`; 5 target(s) — 0 FAIL (pristine hashes match the rc.4 build: ed9e91ce1ee5, 0fd3fdba8bc0, ccaca187d206, c140eb3624e5, e86442e9a240) |
| 8 | `node upgrade/contract-check.mjs` | **exit 0**, `contract-check: 7 check(s) — 0 FAIL, 0 WARN`; `patch.anchors — shell 0.3.0-rc.5, anchor set data: patched-exact ×5`; `shell.forwarder — shell validates and strips origin/host before the Host — the origin-less write rule stays valid`; app `H:\AiAgent\DeepSeekHarness\resources\app.asar (dsh 0.3.0-rc.5)` |
| 9 | `npx vitest run tests/patcher-sevenzip.spec.ts` | **exit 0**, 1 file, 4/4 tests pass (8 ms) |

Additional read-only checks performed (beyond the listed replays):

- **rc.4 anchor set**: `sha256sum patcher/anchors/0.3.0-rc.4.json` = `a3d6c1b715c33b703155bbf878687e9151fab86e96dd7281e1b1cc6378fe07b9` (matches evidence). Node compare vs `0.3.0-rc.5.json`: `files` segment JSON-equal `true` (5 files), `anchorSetVersion`/`shellPackage` equal (`zctx-v0.3-base-1`, `@deepseek-ai/dsh-desktop`), `generatedAt`/`sourceReport` differ (expected: rc.4 report names the rc.4 preadapt tree). Loader resolves anchors by version dynamically (`patcher/zctx-patch.mjs:1460-1468`, `2321`), so no hardcoded list needed — confirmed by replay #7.
- **7z pin (machine state)**: `managedSevenZipPath()` = `C:\Users\ZS\AppData\Local\zctx-patch\bin\7z.exe`; `locateSevenZip()` = `{"ok":true,"path":"C:\\Users\\ZS\\AppData\\Local\\zctx-patch\\bin\\7z.exe","source":"app-managed","volatile":false}`. Files present: `7z.exe` 587568 B sha256 `af982eb399f08be2536fc4240e726e766544e551b5361034ded97e6b66f3ce7d`, `7z.dll` 1920816 B sha256 `2c7da39e0dcb90b2bbbfe0ca676e75b17814d85d1966ef52a9c3d288e6a4ecca` (both match `evidence/harden-evidence.txt`), `License.txt` 6031 B. `7z.exe` VersionInfo FileVersion/ProductVersion `26.00`; `7z.exe i` → `7-Zip 26.00 (x64)`, `Libs: 0 : 26.00 : ...\zctx-patch\bin\7z.dll`, exit 0 (the exe+dll pair loads standalone).
- **Backups**: `del/20261226-zctx-harden/` — `sha256sum -c SHA256SUMS` 9/9 OK (`src/ui/auth.ts`, `src/ui/routes.ts`, `tests/zctx-ui.spec.ts`, `README.md`, `README.zh.md`, `CHANGELOG.md`, `patcher/zctx-patch.mjs`, `patcher/README.md`, `patcher/zctx-patch.d.mts`); `RESTORE.md` names originals, hashes, copy-back and robocopy commands, and the created files with no prior state. `profile-before-harden/SHA256SUMS` 336/336 OK.
- **Profile / deploy state**: installed `C:\Users\ZS\.dsh\profiles\desktop\node_modules\dsh-zcontext\lib\index.js` sha256 `1d90b022898b0d6d046aa9953029f59f09d618f69847eaef88ec9eca9f3b398f` == raw sha256 of the worktree/HEAD `lib/index.js`; guard present in profile `src/ui/auth.ts` (`isLoopbackHost` 6 hits) and profile `lib/index.js:7440,7472,7507,7513`; `dist/client.cjs` profile sha `f0e20526...` is the CRLF variant whose CR-stripped sha equals the worktree build `3ed8d3c2...`; `.zctx-deploy-record.json` hashes match (deployedAt 16:52:04Z). Profile-vs-backup diff: 50 of 336 files differ, content-wise only `lib/index.js`, `lib/index.js.map`, `src/ui/auth.ts` (the rest EOL-only), all 336 backup files preserved. **The profile's `patcher/` is still pre-harden** (no `managedSevenZipPath`, no `0.3.0-rc.4.json`) — consistent with the documented "staging deploy" and the pending step 13 "rotate profile pin"; the full deploy must include `patcher/` (code + anchors) and `patcher/README.md`.
- **Delta secret scan**: added non-bundle lines contain no credential-shaped literal (only `apiKey` identifier text inside the rc.4 anchor ops, identical in kind to rc.5); `detail` remains booleans-only with tests asserting no header value leaks (`tests/zctx-ui.spec.ts:461-468`).

---

## 4. Security analysis of the loopback-Host guard (fast screen)

- `isLoopbackHost` (`src/ui/auth.ts:82-96`) extracts the hostname from the first `host` header (missing/empty → `false`), parses bracketed IPv6 `[...]` (no closing `]` → `false`) or strips the last `:port`, lowercases, and accepts only `127.0.0.1`, `localhost`, `::1`.
- `authorizeRequest` (`:119-128`): a present token header stays authoritative; without one, non-loopback Host → `false` before same-origin/loopback arms.
- `authorizeWrite` (`:158-163`): present token authoritative; token-less requires loopback socket **and** loopback Host, then absent-origin or same-origin.
- All three routes (`src/ui/routes.ts:151,171,234`) go through `authorizeRequest`/`authorizeWrite`; `describeWriteRefusal` (`:167-170`) adds `loopback-host=` as a boolean only; README/README.zh/CHANGELOG/patcher README say "five booleans" and match.
- DNS-rebinding shape checked: a page on `evil.example:18787` resolved to 127.0.0.1 sends `Host: evil.example:18787` and `Origin: http://evil.example:18787` — same-origin would be true, `isLoopbackHost` false → refused for read and write (unit `tests/zctx-ui.spec.ts:424-447`; route-level 403 + no `edit` call `:665-680`). Suffix tricks (`127.0.0.1.evil.example`, `localhost.evil.example`) refused; loopback names with/without port and `[::1]` pass.
- Residual parsing notes (checked, **not findings**): bracketed parsing ignores any suffix after `]` (`Host: [::1]evil.example` → true) and the port suffix is not validated (`Host: 127.0.0.1:junk` → true); unbracketed `::1` and `localhost.` are refused (fail-closed). None of these is constructible by a browser as a `Host` header (the Host is derived from the URL host; `new URL('http://[::1]evil.example/')` throws, `http://localhost:x@evil.example` yields host `evil.example`), and a raw local client able to send such a Host could simply send `Host: 127.0.0.1`. No privilege gain; optional future tightening only.
- The real-device claim (0.3.0 shell forwards with `Host: 127.0.0.1:<port>` and `verify-desktop` 7/7 including `host.configWrite → HTTP 200`) was **not replayed** (starting the desktop app is forbidden); it is supported by `evidence/harden-verify-desktop.txt` (timestamp 16:52:35Z, 31 s after the deploy record 16:52:04Z) and the verified fact that the profile carries the harden build. See §6.

---

## 5. Scorecard (after S1 re-check on `71f4bfa`)

| Dimension | Score | Evidence |
|---|---:|---|
| 正确性 | 25 / 25 | Guard logic `src/ui/auth.ts:82-96,119-128,158-163,167-170`; all token-less arms require loopback Host, missing Host fails closed; token arm unchanged; tests `tests/zctx-ui.spec.ts:125-133,408-447,458-469,646-680,774`; replays: `pnpm lint` exit 0, `pnpm test` 42 files / 847 tests exit 0 (on `599af0f` and on `71f4bfa`), face-on-build 4 asars 5/5 exit 0, contract-check 7 checks 0 FAIL exit 0 (on `599af0f` and `71f4bfa`), banner handshake 5/5 exit 0, `locateSevenZip()` app-managed |
| 完整性 | 20 / 20 | Delta 12 files +386/−24 matches brief; each claimed item present: `isLoopbackHost` + both arms (`auth.ts`), tests (+6: 4 new 7z spec + 2 new `it` in `zctx-ui.spec.ts:424,665`), `managedSevenZipPath`/`locateSevenZip` (`zctx-patch.mjs:3555-3605`), `d.mts:633,644`, rc.4 anchors (131 lines, sha a3d6c1b7…, files == rc.5, face-on-build 5/5), docs `README.md:265,302`, `README.zh.md:268,305`, `CHANGELOG.md:8-25`, `patcher/README.md:254-257,300-305`; S1 fix delta `599af0f..71f4bfa` = 2 files, +6/−3 |
| 一致性 | 20 / 20 | Docs/tests/d.mts/impl agree (five booleans; probe order; `app-managed` source); S1 fixed in `71f4bfa`: flow comment `patcher/zctx-patch.mjs:3784` now `(explicit → standard install → app-managed copy → volatile PATH hit, flagged)`, not-found `reason`/`guidance` `:3602-3603` name the app-managed copy, guarded by assertions `tests/patcher-sevenzip.spec.ts:42-44` (`miss.reason` contains `app-managed`, `miss.guidance` contains `zctx-patch`). (Note: `governance/merge-ledger.md:133` still records the DNS-rebinding limit / rc.4 anchors as open — prior-wave ledger entry, closed by this wave's merge entry at step 13, not part of this delta.) |
| 可验证性 | 15 / 15 | Every replay reproducible with exit codes above; evidence log 42/847 == replay 42/847; rc.4 anchor sha == evidence; 7z hashes == evidence; profile `lib/index.js` sha == worktree raw sha `1d90b022…` == deploy record; backup manifests verify 9/9 and 336/336; fresh build reproduces HEAD `lib/index.js` (`git hash-object` == `HEAD:lib/index.js`); fix commit `71f4bfa` replayed (lint, spec, full suite, contract-check, rc.4 face-on-build; `patcher/zctx-patch.mjs` sha256 8a07ef4d…, `tests/patcher-sevenzip.spec.ts` sha256 d95fcabc…) |
| 安全回滚 | 10 / 10 | Pre-edit backup 9 files verified + `RESTORE.md` (originals, hashes, copy-back, robocopy, created-files list); profile pre-deploy backup 336 files verified; new files (`anchors/0.3.0-rc.4.json`, `tests/patcher-sevenzip.spec.ts`, 7z bin) declared as no-prior-state; no credential literals in delta; `detail` booleans-only with leak tests; guard closes the documented rebinding limit; generated `lib/index.js`/`.map` restorable from git `331e75c` and reproducible (verified) |
| 可维护性 | 10 / 10 | Single-purpose helper with rationale comment (`auth.ts:74-96`), internal-only export (`src/ui/index.ts:23`, not in `lib/index.d.ts` — verified no public surface change), d.mts updated, tests named by behavior, bilingual docs updated, no duplication; S1 fix adds a regression assertion for the message |
| **Total** | **100 / 100** | |

**Hard-fail check**: no fabricated evidence/scores (every hash and count re-derived in this review); no security-baseline violation (guard is fail-closed for browser-constructible Host values; no credentials touched); 正确性 25 ≥ 23; 安全回滚 10 ≥ 9; tests pass (847/847 on `599af0f` and `71f4bfa`); no OPEN blocker; no OPEN suggestion (S1 FIXED and verified). Total 100 ≥ 98.

---

## 6. Could not verify

1. **`verify-desktop` 7/7 on the live app** — not replayed (starting the desktop app is forbidden by the brief). Relies on `evidence/harden-verify-desktop.txt`; corroborated only indirectly: profile `lib/index.js` == HEAD build sha `1d90b022…`, guard present in profile `src/ui/auth.ts`, deploy record timestamp precedes the verify run by 31 s.
2. **A real preadapt extraction using the app-managed 7z** — not replayed (would download/extract an installer). The unit tests inject `run7zImpl`; the 16:53Z scheduled-task run in the evidence log was executed from the pre-harden main tree, so it used the TRAE PATH hit, not the managed copy. Standalone loading of the pinned pair was verified (`7z.exe i` → 7-Zip 26.00 + `bin\7z.dll`).
3. **The 0.4.0-rc.1 discovery** in `evidence/harden-evidence.txt` — read only; out of scope of this delta, not re-run.
4. **Mimosa deep scan result** (`scan-job-my4ntyoj-806057e520abf9ae`, checkpoint: running) — not available at review time; not part of this review's brief.
5. **Merge / tag / push / profile pin rotation / closeout** (progress step 13) — pending by design; the profile is in the documented staging state (UI runtime harden; `patcher/` still pre-harden) and must be fully rotated at closeout (including the `71f4bfa` patcher text).

---

## 7. Below 98?

No — total **100/100** after the S1 re-check.

---

## Addendum — S1 re-check (71f4bfa)

Head checked: `71f4bfa71daddcfae4c627466463197a16eff709` (`feat/ZCTX-HARDEN`), commit message `fix(ZCTX-HARDEN): review S1 — the 7z not-found message and flow comment name the app-managed copy`.

- Delta `git diff --stat 599af0f..71f4bfa`: 2 files, +6 / −3 — `patcher/zctx-patch.mjs` 6 lines (3 changed lines: `reason`, `guidance`, flow comment), `tests/patcher-sevenzip.spec.ts` +3 lines (two assertions + comment). Nothing else changed.
- `git status --short` before replays on `71f4bfa`: **empty**.
- Fix content (as committed):
  - `patcher/zctx-patch.mjs:3602` — `` reason: `7-Zip not found (standard install dirs, app-managed copy ${managedPath ?? managedSevenZipPath()} and PATH lookup all missed)` ``
  - `patcher/zctx-patch.mjs:3603` — `` guidance: `install 7-Zip into C:\\Program Files\\7-Zip (https://www.7-zip.org/), copy 7z.exe + 7z.dll into ${managedSevenZipPath()}, or pass --seven-zip <path to 7z.exe>` ``
  - `patcher/zctx-patch.mjs:3784` — `// 5. Locate 7-Zip (explicit → standard install → app-managed copy → volatile PATH hit, flagged).`
  - `tests/patcher-sevenzip.spec.ts:42-44` — asserts `miss.reason` contains `app-managed` and `miss.guidance` contains `zctx-patch`.
- Replays on `71f4bfa`:
  - `pnpm lint` → `tsc --noEmit`, **exit 0**.
  - `npx vitest run tests/patcher-sevenzip.spec.ts` → **exit 0**, 1 file, 4/4 tests pass.
  - `pnpm test` → **exit 0**, `Test Files 42 passed (42)`, `Tests 847 passed (847)`.
  - `node upgrade/contract-check.mjs` → **exit 0**, `7 check(s) — 0 FAIL, 0 WARN`.
  - `node upgrade/face-on-build.mjs --asar .../preadapt/0.3.0-rc.4/app/resources/app.asar` → **exit 0**, `5 target(s) — 0 FAIL`.
  - `grep -n "Locate 7-Zip" patcher/zctx-patch.mjs` → `3784:    // 5. Locate 7-Zip (explicit → standard install → app-managed copy → volatile PATH hit, flagged).`
  - Not-found text replay: `locateSevenZip({ managedPath: 'C:/nonexistent-7z/7z.exe', standardPaths: [], whereImpl: () => undefined })` →
    `reason`: `"7-Zip not found (standard install dirs, app-managed copy C:/nonexistent-7z/7z.exe and PATH lookup all missed)"`,
    `guidance`: `"install 7-Zip into C:\\Program Files\\7-Zip (https://www.7-zip.org/), copy 7z.exe + 7z.dll into C:\\Users\\ZS\\AppData\\Local\\zctx-patch\\bin\\7z.exe, or pass --seven-zip <path to 7z.exe>"`.
  - `git hash-object` of all six build outputs still equals `HEAD:<path>` after the `pnpm test` replay (the four EOL-only ` M` entries reappear after tsdown, identical to the `599af0f` behaviour); HEAD still `71f4bfa`.
- **S1 verdict: FIXED.** The comment and both not-found strings now name the app-managed copy, and the new assertions pin it. Test count stays 847 (assertions added inside an existing `it`).
- Note (not a finding, no action requested): `reason` uses `managedPath ?? managedSevenZipPath()` while `guidance` uses `managedSevenZipPath()`; they differ only for a programmatic caller passing a custom `managedPath` (production passes none, so the real CLI text is identical), and the new `guidance` assertion relies on the default path. Cosmetic wording "copy 7z.exe + 7z.dll into <…>\bin\7z.exe" names the file rather than the directory; readable as is.
- Score change: 一致性 19 → 20 (S1 closed); **total 99 → 100/100**. No findings remain open.
