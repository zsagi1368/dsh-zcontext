# Official-upgrade runbook (`upgrade/`)

How dsh-zcontext is adapted when the official DSH desktop app ships a new
version — in the fewest tokens and the shortest time, with every conclusion
backed by a probe output rather than a reading of the code.

## Why this runbook exists

The first 0.3.0 pass (ZCTX-030RC4) spent two research subagents at about
6.3 M tokens each and did not deliver; the second pass (ZCTX-030RC5) delivered
with the main line editing one worktree and letting scripts read the code. The
difference was not effort — it was where the tokens went.

## Principles

1. **Scripts read the code; the agent reads PASS/FAIL and bounded windows.**
   No subagent reads whole packages. A window is read with a needle and a
   size, never a whole file.
2. **The official upgrade guides come first.** They are the authoritative and
   cheapest statement of what a version changed. On the 0.3.0 wave every
   question asked had a guide that answered it (`react-19-client-runtime`,
   `tool-registry-roots`, `chat-tools`) among 83.
3. **One hypothesis, one cheap evidence step, then the fix.** On 0.3.0 three
   fixes were built on unverified assumptions (a "missing createElement", an
   "ESM-interop shape", an "Origin: dsh-app://app" header) and each cost a full
   build → deploy → verify cycle before the evidence disproved it. The evidence
   step is one probe run; the wrong fix is five.
4. **A probe judges after the action and polls; a fixed sleep is not a check.**
   The same build showed its left-menu entry at 4 s and at 16 s after a reload.
5. **Deploy is bytes AND a pin rotation.** A byte copy into the profile without
   rotating the `package.json` pin is overwritten by the plugin manager at the
   next start (it happened on 2026-11-21).
6. **Third-party extracts stay out of the scanned workspace.** Copies of
   official code used for reading go to `del/<date>-asar-probe-extracts/`
   (with `RESTORE.md`) — the security pre-commit hook scans the session
   workspace and flags them.

## Flow

| # | Step | Command | Done when |
|---|------|---------|-----------|
| 0 | Guides since the last adapted version | `node upgrade/guide-digest.mjs <app.asar> <fromVersion> --grep "client\|tool\|react\|plugin\|slot\|chat\|context"` | the plugin-relevant guides are read in full |
| 1 | Consumed-surface contracts | `node upgrade/contract-check.mjs` | no `FAIL`; every `WARN` understood |
| 2 | Patch anchors | `node patcher/zctx-patch.mjs status` → on drift `reanchor` (see `patcher/README.md`: hand-adaptation rules, patch text face) → simulate on an asar **copy** → `reanchor --accept` → `node upgrade/face-on-build.mjs --asar <pristine app.asar>` | `patch.anchors` PASS for the new shell version; `face-on-build` 5/5 on the new build |
| 3 | Source | `pnpm lint && pnpm test && pnpm build` | all green, `client banner handshake: all checks PASS` |
| 4 | Deploy to the profile | byte-copy `lib/ dist/ src/` after backing up the previous install to `del/` | tree hashes identical |
| 5 | Real machine, plugin mode | `node upgrade/verify-desktop.mjs` (launches the app with a DevTools port) | `7/7 PASS` |
| 5b | On any FAIL | `node upgrade/console-capture.mjs` | the real exception is on record (not a guess) |
| 6 | Real machine, patched mode | app closed → `node patcher/zctx-patch.mjs auto --yes` → `verify-desktop` again | `patchFace: present`, `7/7 PASS`, `contract-check` clean |
| 7 | Land it | review → merge `--no-ff` → tag → push → rotate the profile pin to the merge commit → `pnpm install` in the profile → `verify-desktop` once more | `node_modules/dsh-zcontext` equals the tagged commit |
| 8 | Closeout | lessons, `README` / `CHANGELOG`, `del/` RESTORE notes, `ZCTX-Patch-Auto` task exit 0 | nothing left open, or it is listed for the owner |

## Tools

| Tool | Reads | Tells you |
|------|-------|-----------|
| `guide-digest.mjs` | the app's bundled upgrade guides | what changed between two versions, one line per guide |
| `contract-check.mjs` | the installed app (patcher status + archive text) | which consumed surface drifted, and which step to redo |
| `verify-desktop.mjs` | the running desktop webview over the DevTools protocol | entry, panel render, console, host routes, settings save, speech assets — PASS/FAIL |
| `console-capture.mjs` | the webview's console during a fresh load | the exception behind a blank panel (the host logs it once, then stays silent) |
| `face-on-build.mjs` | a real `app.asar` or an extracted tree | every patch target of that build patches and passes the patch text face (the unit suite only has fixtures) |
| `asar-read.mjs` | Electron archive | shared read-only reader for the tools above |

`app.asar` path: `<app dir>/resources/app.asar` (default app dir
`H:\AiAgent\DeepSeekHarness`, override with `--app-dir` or `ZCTX_APP_DIR`). Real
builds to run `face-on-build` on: the installed app, the pristine copies the
patcher keeps under `H:\AiAgent\zctx-backup\<stamp>\app.asar`, and any
extracted tree. The patcher's binding collector is exact (TypeScript syntax
tree) wherever the compiler resolves — a dev checkout, the scheduled task — and
says so in the reanchor report; inside an installed plugin it falls back to a
line heuristic whose limits are listed in `patcher/zctx-patch.mjs`.

## What 0.3.0 changed (with the evidence)

| Surface | Before (0.2.2) | 0.3.0 | Evidence |
|---------|----------------|-------|----------|
| Client `apply` second argument | never passed by the loader | `{ providers }` plus non-enumerable provider handles `React`, `fetchText` — **not** React | one-shot shape capture in the webview: `adapters keys=providers`, `adapters.React → { get, getSnapshot, subscribe }` |
| React for client plugins | shared module table | same — `require('react')` is a usable namespace (React 19.3) | guide `react-19-client-runtime`; capture: `namespace=ok`, `createElement('br')` returns an element |
| A crashed slot entry | — | `SlotErrorBoundary` renders `<div data-slot-error="…">`, logs `slot entry crashed` once, stays failed for the page life | `dsh-client-ui-renderer` source; `data-slot-error="main"` in the DOM |
| Desktop shell → Host requests | direct loopback HTTP | the shell validates `Origin: dsh-app://app`, then strips `origin`/`host` before forwarding | `forwardWebRequest` in the shell's `lib/main.js` |
| Host HTTP | unauthenticated | every request needs the desktop credential; a client without it is refused before any plugin route runs | external `curl` to the plugin routes without the credential → `403 {"error":{"type":"forbidden"}}` (the Host's body, not the plugin's), 2026-12-25 on the real device |
| Chat preset tools | plugin tools reachable | `tool-registry-native.allow: [web_search, web_fetch]`; other tools answer `UNKNOWN_TOOL` | guide `v0.3.0-rc.2/chat-tools`; `contract-check` → `preset.chat-tools` |
| Five patch targets | — | the two trailing `export { … };` lines drifted (anchors dead); once re-anchored, liveness alone passes a build whose agent-loop no longer imports `SessionLogOffset` | `reanchor` report (2/5 DRIFTED); patch text face `dependency-missing`; `face-on-build` 5/5 on real 0.2.2-rc.3 / 0.2.2-rc.5 / 0.3.0-rc.5 |

## Known limits on 0.3.0

- **Tools need a standard session.** Chat sessions are web-tools-only by
  official design; the static guidance section and the nudge still reach a chat
  session whose model cannot call the tools.
- **A model turn is not part of the probes.** `verify-desktop` proves boot,
  delivery (`host registry lists=4`), panel and settings; the request-time patch
  path is exercised only by a real conversation, which spends the owner's quota.
