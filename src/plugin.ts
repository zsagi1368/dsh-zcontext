/**
 * dsh-zcontext plugin — the W4 wiring (task card W4 §2).
 *
 * `ZcontextPlugin` extends the cordis `Service` base through the PEER
 * STRUCTURAL contract: the host's `@deepseek-ai/cordis` is required lazily
 * at load time and, when absent, a local structural shim with the same
 * `(ctx, name)` constructor surface takes over — the class always loads
 * (fail-soft, plan §3: "cordis 只类型引用 + lazy require").
 *
 * Faces registered when `enabled` (default true), each behind a capability
 * probe (AutoPilot probes mode): a missing host service skips its face with
 * a log line and never breaks boot —
 *
 *   - `session/event` feed  → maintains per-session FoldStores + window cache
 *   - `ctx.tools.register`  → the four zctx tools (defineTool-wrapped, S3/S8)
 *   - `systemPrompt.section`→ the static byte-stable guidance (S10, no complete)
 *   - `systemPrompt.context`→ the threshold nudge with **required: true** (B2:
 *     survives the official suppressRuntimeContext filter that drops
 *     non-required contributions, system-prompt/src/index.ts:627-628)
 *   - `commands.register`   → the `/zctx` command
 *   - `llm/stream` (outer)  → the S1 preflight listener (v0.2.0 V4,
 *     RES-adapter-route §11b S1): estimates the request's context before the
 *     wire; mode 'observe' (DEFAULT) only records the calibration ledger
 *     (estimate vs the real usage that follows), mode 'enforce' (opt-in,
 *     R2) short-circuits a hit with the official CONTEXT_WINDOW_EXCEEDED
 *     finish so the compaction recovery chain takes over; mode 'off'
 *     registers nothing.
 *   - `llm/stream` (inner)  → the read-only cache-observe listener (v0.2.0
 *     V2, RES-observe-route a.2/a.3): per-attempt request snapshots +
 *     prefix-break classification land in the per-session store's
 *     process-memory ledgers; attemptCapture is opt-in (`observe.attemptCapture`).
 *     Strictly observational — never short-circuits (the preflight listener
 *     above is the only short-circuiting face).
 *   - `llm/stream` (inner)  → the P6-E autoFold listener (v0.3, RES-bc §9.1
 *     MUST 5): the THIRD face beyond observe/enforce, armed by
 *     `autofold.enabled` (default false — v0.3 explicit opt-in). On a V4
 *     trigger hit the chain folds server-side (deterministic selection →
 *     purpose-marked summary supply → validator gates → fold-engine surface
 *     replace → transient-retry/halving/digest degradation), then passes the
 *     request through unconditionally (fail-open, bc F1.20). Registered
 *     INNERMOST: a preflight 'enforce' short-circuit suppresses it (warned
 *     at wire time when both are on).
 *   - `globalThis.__zctxPatch__` → the P4 patch-bridge face (v0.2.1, plan §3
 *     补丁连接设计): the receiving side of the ONE-LINE forwarding stub the
 *     external app.asar patcher inserts into the OFFICIAL PiAiAdapter — wire
 *     faces for OFFICIAL-route requests ride the same per-session ledger;
 *     without the patch the mount is inert (pure-plugin face unchanged).
 *
 * The nudge context provider is a PURE function of (pressure, budget,
 * ranges): it contributes '' (nothing on the wire) unless a threshold was
 * crossed since the last evaluation — the 跨越计次重付 cache model. It
 * consumes the official AssembleContext (W4-4): when the assembly carries the
 * agent's session the evaluation is attributed to that session (per-session
 * pressure), falling back to the most recently created session otherwise.
 * The context window is resolved asynchronously from the routed model info and
 * cached per session; without it the provider contributes nothing honestly.
 * Below the CCM legal domain (W < 32768) the whole automatic face stays off
 * (engine-layer gate; tools remain usable).
 *
 * Zero independent storage: per-session FoldStores attach lazily on first
 * use (the blessed resume-restore scan) and are maintained from the feed.
 *
 * @module plugin
 */

import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  AutoFoldListener,
  createCompactionSupply,
  createExternalSupply,
  parseSummarizerKind,
  resolveBudgetField,
} from './autofold.ts'
import { zctxDebug, zctxDebugJson, zctxDebugEnabled } from './debug.ts'
import {
  assertZctxProvidersResolvable,
} from './adapter/providers.ts'
import type { ResolvedZctxProvider } from './adapter/providers.ts'
import { createZctxAdapterClass } from './adapter/zctx-adapter.ts'
import { loadAdapterFaces, loadSupportedProtocols } from './adapter/host.ts'
import type { HostLlmFace } from './adapter/host.ts'
import { computeBudget } from './budget.ts'
import { buildZctxCommand } from './command.ts'
import { configDefaults, configSchema } from './config.ts'
import type { ConfigSchemaLike, ZcontextConfig } from './config.ts'
import { CCM_MIN_CONTEXT_WINDOW, foldableRanges } from './fold-engine.ts'
import { buildGuidanceSection } from './guidance.ts'
import { nudgeContextText } from './nudge.ts'
import { ObserveListener } from './observe.ts'
import type { ObserveStoreAccess } from './observe.ts'
import { PreflightListener } from './preflight.ts'
import { createGuardObserveBridge } from './guard-observe-bridge.ts'
import type { GuardObserveBridge } from './guard-observe-bridge.ts'
import { mountPatchBridge, readPatchMarker } from './patch-bridge.ts'
import { FoldStore, type FoldStoreLedgerSink } from './store.ts'
import { LedgerStore, defaultLedgerPath } from './storage/db.ts'
import {
  buildZctxTools,
  resolveDefineTool,
  routedRequestTarget,
} from './tools.ts'
import type {
  LoggerLike,
  LlmRuntimeLike,
  TokenMeterLike,
  ZctxToolRuntime,
} from './tools.ts'
import type {
  MeterAnchorLike,
  SessionEventLike,
  SessionLike,
  ValidatorConfig,
  WireSnapshot,
} from './types.ts'
import { attachUi, createSnapshotSource, createTransitionSink, detectFaceActivation } from './ui/index.ts'
import type { FaceHealthView, ZctxSnapshot } from './ui/index.ts'
import { readDesktopLocaleFile } from './ui/desktop-locale.ts'

/** Service name the plugin registers under. */
const SERVICE_NAME = 'dsh-zcontext'

/** Nudge context registration metadata (official PromptContext subset). */
export const NUDGE_CONTEXT_NAME = 'zctx-nudge'

/** Nudge context join order (after core layers, before the guidance section). */
export const NUDGE_CONTEXT_ORDER = 800

/**
 * Structural subset of the official `AssembleContext` the PromptContext.text
 * provider receives (system-prompt/src/index.ts:42-50 and :85 —
 * `text: string | ((context: AssembleContext) => string)`). The official
 * host builds it through `assembleContextFor` (agent/src/dispatch.ts:174)
 * as `{ agent, scope: agent, signal }`, and the Agent exposes its Session
 * (agent-loop/src/agent.ts:127) — so the nudge provider can attribute the
 * assembly to ITS session when the context is reachable.
 */
interface AssembleContextLike {
  /** The agent the assembly is for (official scope === agent). */
  readonly agent?: { readonly session?: unknown }
  /** Scope key of the assembly (officially the same Agent object). */
  readonly scope?: { readonly session?: unknown }
  /** Turn control signal (present but unused by this provider). */
  readonly signal?: unknown
}

// ---------------------------------------------------------------------------
// Structural host context + Service base (cordis peer, lazy require).
// ---------------------------------------------------------------------------

/**
 * Structural host context handed over by the cordis container. Every member
 * is optional: consumers capability-probe and degrade (plan §4).
 */
export interface HostContextLike {
  readonly logger?: LoggerLike
  readonly tools?: {
    register?(definition: unknown): unknown
  }
  readonly systemPrompt?: {
    section?(spec: unknown): unknown
    context?(spec: unknown): unknown
  }
  readonly commands?: {
    register?(definition: unknown): unknown
  }
  readonly tokenMeter?: TokenMeterLike
  readonly llm?: LlmRuntimeLike
  /** Cordis reflection (present on real contexts; probed by the Service base). */
  readonly reflect?: {
    provide?(name: string, value: unknown): unknown
  }
  /** Cordis event subscription; returns a disposer on real contexts. */
  on?(event: string, listener: (...args: never[]) => unknown): unknown
}

/** Instance surface the Service base guarantees. */
interface ServiceInstance {
  ctx: unknown
  name: string
}

/** Constructor surface of the cordis Service base (structural). */
type ServiceCtor = new (ctx: HostContextLike, name: string) => ServiceInstance

/**
 * Fail-soft structural mirror of the cordis Service base: stores ctx/name
 * without registering on a reflection service (used when the host package is
 * not resolvable from this module).
 */
class StructuralServiceShim implements ServiceInstance {
  readonly ctx: unknown
  readonly name: string
  constructor(ctx: HostContextLike, name: string) {
    this.ctx = ctx
    this.name = name
  }
}

const nodeRequire = createRequire(import.meta.url)

/** Resolve the host's cordis Service lazily; undefined keeps loading fail-soft. */
function loadCordisService(): ServiceCtor | undefined {
  try {
    const mod = nodeRequire('@deepseek-ai/cordis') as { Service?: unknown }
    const resolved = typeof mod?.Service === 'function' ? (mod.Service as ServiceCtor) : undefined
    zctxDebug(
      `loadCordisService: '@deepseek-ai/cordis' import OK; Service is ${resolved === undefined ? 'NOT a function (undefined chosen)' : 'a function (real Service base)'}`,
    )
    return resolved
  } catch (error: unknown) {
    zctxDebug(
      `loadCordisService: '@deepseek-ai/cordis' import FAILED (${error instanceof Error ? error.message : String(error)}) — falling back to the structural shim base (inject discipline inactive)`,
    )
    return undefined
  }
}

/** The Service base this plugin extends: the host's real one when resolvable. */
const ServiceBase: ServiceCtor = loadCordisService() ?? StructuralServiceShim

zctxDebug(`module loaded from ${import.meta.url}; ServiceBase = ${ServiceBase === StructuralServiceShim ? 'StructuralServiceShim (shim)' : 'real cordis Service'}`)

/**
 * How many zctx tools the HOST tool registry lists (ZCTX-030RC5). The plugin's
 * `toolFaceRegistered` counter is its own bookkeeping; a session's tool list is
 * drawn from the host registry (official guide tool-registry-roots), so a
 * nonzero count here is the observable "registered AND delivered" fact.
 * Read-only and total: recognized listings are an array, a Map or a plain
 * object; ANY other shape returns undefined ("cannot be asked") — never 0,
 * which would read as "not delivered".
 * @internal
 */
export function zctxToolsInRegistry(tools: unknown): number | undefined {
  const getAll = (tools as { getAll?: unknown } | null | undefined)?.getAll
  if (typeof getAll !== 'function') return undefined
  try {
    // Called with the registry as `this` — a class method may rely on it.
    const listed: unknown = (getAll as () => unknown).call(tools)
    const isPlainObject = (value: unknown): value is Record<string, unknown> => {
      if (value === null || typeof value !== 'object') return false
      const proto: unknown = Object.getPrototypeOf(value)
      return proto === Object.prototype || proto === null
    }
    const entries: unknown[] | undefined = Array.isArray(listed)
      ? listed
      : listed instanceof Map
        ? [...listed.values()]
        : isPlainObject(listed)
          ? Object.values(listed)
          : undefined
    if (entries === undefined) return undefined
    return entries.filter((entry) => {
      const name = typeof entry === 'string' ? entry : (entry as { name?: unknown } | null)?.name
      return typeof name === 'string' && name.startsWith('zctx_')
    }).length
  } catch {
    return undefined
  }
}

/** Parse "25,50,75,90" into ascending threshold numbers (invalid entries dropped). */
export function parseThresholds(spec: string): number[] {
  const seen = new Set<number>()
  for (const part of spec.split(',')) {
    const value = Number(part.trim())
    if (Number.isFinite(value) && value >= 0 && value <= 100) seen.add(value)
  }
  return [...seen].sort((a, b) => a - b)
}

// ---------------------------------------------------------------------------
// The plugin class.
// ---------------------------------------------------------------------------

/**
 * The dsh-zcontext plugin (cordis class plugin, constructed with
 * `(ctx, config)`; config validated through the static Config schema).
 */
export class ZcontextPlugin extends ServiceBase {
  /**
   * Services this plugin requires (cordis inject discipline). Each key is
   * read-verified against the provider's registration name on the anchor tree
   * (v0.2.1 P0, tasks/ZCTX/cards/P0-inject-fix.md — a wrong key means the
   * plugin stays silently PENDING, which is worse than a loud throw):
   *
   *   - `tools`        core/tools/src/index.ts:850        `super(ctx, 'tools')`
   *   - `systemPrompt` core/system-prompt/src/index.ts:442 `super(ctx, 'systemPrompt')`
   *   - `commands`     interaction/commands/src/index.ts:277 `super(ctx, 'commands')`
   *   - `llm`          llm/llm/src/index.ts:354            `super(ctx, 'llm')`
   *   - `tokenMeter`   llm/token-meter/src/index.ts:111    `super(ctx, 'tokenMeter')`
   *   - `webServer`    host/webserver/src/index.ts (the web/desktop profile
   *                    provides it; ZCTX-UI P0 — without this declaration
   *                    `ctx.get('webServer')` returns undefined while that
   *                    provider is not ACTIVE, so the UI routes silently never
   *                    registered on the real desktop host: GET /zctx-ui → 404).
   *                    The dsh-headless profile does NOT mount dsh-zcontext at
   *                    all, so no headless PENDING regression; the route layer
   *                    still capability-probes `register` and degrades no-op.
   *
   * P3 HF-02 (AUD-host-faces §8): the v0.2.1 declaration also listed
   * `'sessions'` — a DECLARED-BUT-NEVER-READ key (grep across src: zero
   * `ctx.sessions` consumers; session access goes through the `session/*`
   * event feed and the tool/preflight/adapter faces' own session args). A
   * declared hard dependency with no consumer turns the official
   * session-controller service into a silent boot blocker (PENDING), which
   * contradicts the read-verified discipline above — the key was removed
   * (E-repro HF-02 3/3: five keys present, no sessions → the plugin stayed
   * PENDING until a sessions stub was added; after removal it mounts).
   *
   * The official convention is `BasicCompactionEngine.inject =
   * ['llm', 'tokenMeter', 'sessions']` (compaction-basic/src/index.ts:114) —
   * the official engine READS its sessions dependency, which is exactly the
   * difference: declare what you consume, consume what you declare.
   * Without this declaration the constructor's `ctx.tokenMeter`/`ctx.llm`
   * reads throw `cannot get property "X" without inject`
   * (vendor/cordis/src/reflect.ts:144) — the v0.2.0 real-device failure.
   * `ctx.logger` (own Context property, cordis context.ts:81) and `ctx.on`
   * (mixin accessor) need no declaration.
   */
  static inject: string[] = ['tools', 'systemPrompt', 'commands', 'llm', 'tokenMeter', 'webServer']
  static Config: ConfigSchemaLike = configSchema

  /** Host context (structural duck-type; capability-probed per face). */
  readonly ctx: HostContextLike

  /** Resolved plugin configuration (plan §3 contract). */
  readonly config: Readonly<ZcontextConfig>

  private readonly stores = new WeakMap<object, FoldStore>()
  private readonly windowCache = new WeakMap<object, number>()
  private readonly lastPressure = new WeakMap<object, number>()
  private readonly liveSessions = new Set<object>()
  private readonly runtime: ZctxToolRuntime
  /** ZCTX-POLISH W1: durable SQLite ledger sink (fail-soft; may be closed). */
  private readonly ledgerSink: FoldStoreLedgerSink | undefined
  private readonly ledgerStore: LedgerStore | undefined
  /** The observe face's listener; undefined when the face is off (config or capability). */
  private observe: ObserveListener | undefined
  /** The S1 preflight face's listener; undefined when preflightMode is 'off'. */
  private preflight: PreflightListener | undefined
  /**
   * The P6-E autoFold face's listener; undefined when the face is gated off
   * (autofold.enabled=false or a loud config gate failed). Registered
   * INNERMOST (after the preflight listener — enforce precedence documented
   * in autofold.ts).
   */
  private autofold: AutoFoldListener | undefined
  /**
   * The S2 adapter face's registration continuation (undefined when the face
   * gated off synchronously). The constructor is synchronous (cordis), so
   * the async registration is a tracked continuation: failures log honestly
   * inside, never throw — and tests/status can await the settled state.
   */
  adapterRegistration: Promise<void> | undefined
  /**
   * The adapter face's health view (P3 HF-10 status segment): the state the
   * registration continuation last reached + its routes + the mapping source.
   * Set synchronously by wireAdapterFace (every gate records), refined by the
   * async continuation. `adapterFaceSettled` flips true when the continuation
   * resolves (the status segment renders it as a fact).
   */
  private adapterFaceHealth: { state: string; routes: readonly string[]; mappingSource?: string } = {
    state: 'not wired',
    routes: [],
  }
  private adapterFaceSettled = true
  private warnedWindowFailure = false
  /**
   * The P6-C guard-observe bridge: the log-only consumer of the patched
   * base-context chain's `cache/guard-observe` session events (process-memory
   * summaries per session, surfaced in zctx_status). Created in the
   * constructor with the ctx logger (zero cost when the patch is absent — no
   * event ever arrives) and fed from the session/event firehose under the
   * `patch.guardObserveEvents` switch.
   */
  private readonly guardBridge: GuardObserveBridge
  /**
   * The P4 patch-bridge face (external app.asar patch receiver): the mount
   * state string the status segment renders, the lazily-loaded host faces
   * (attribution headers for the wire faces), and whether that load settled.
   * No ctx service access — the mount needs no inject declaration.
   */
  private patchMountState = 'idle (not armed)'
  private patchHost: HostLlmFace | undefined
  private patchHostLoaded = false
  /**
   * ZCTX-UI face-activation counters (DESIGN §4 / B4 seam): wire*Face records
   * successful registrations here so the face probe can render an honest view.
   * Only additions — the degrade/skip semantics of each face are unchanged.
   */
  private toolFaceRegistered = 0
  private toolFaceBuilt = 0
  private guidanceRegistered = false
  /** Transition-deduping visible sink for face degradation (Z28: stderr, not ctx.logger). */
  private readonly faceSink = createTransitionSink()
  /** The UI snapshot source (thin delegate behind public `snapshotFor`). */
  private readonly snapshotSource: ReturnType<typeof createSnapshotSource>

  constructor(ctx: HostContextLike, config: Partial<ZcontextConfig> = {}) {
    super(ctx, SERVICE_NAME)
    this.ctx = ctx
    this.config = Object.freeze<ZcontextConfig>({ ...configDefaults, ...config })
    // ZCTX-POLISH W1: open the durable SQLite ledger (fail-soft — a broken DB
    // never affects the fold main chain). Home resolution: DSH_HOME (zDSH
    // self-contained install) → host-provided session dir → os.homedir()/.dsh.
    {
      const home = process.env.DSH_HOME !== undefined && process.env.DSH_HOME !== ''
        ? process.env.DSH_HOME
        : join(homedir(), '.dsh')
      const opened = new LedgerStore(defaultLedgerPath(home))
      if (opened.available) {
        this.ledgerStore = opened
        this.ledgerSink = opened
      } else {
        zctxDebug(`ledger open failed — durable stats disabled (${opened.openError})`)
      }
    }
    if (zctxDebugEnabled()) {
      // P6-D2 diagnostic: the decisive surface — what the host actually
      // handed over in THIS composition. Dumped through the env-gated
      // stderr sink (Z28), never through ctx.logger.
      const face = (value: unknown): string =>
        value === undefined ? 'undefined' : typeof value === 'function' ? 'function' : typeof value
      zctxDebug(
        `constructor: ctx surface = { on: ${face(ctx.on)}, tools: ${face(ctx.tools)}, tools.register: ${face(ctx.tools?.register)}, ` +
          `systemPrompt: ${face(ctx.systemPrompt)}, systemPrompt.section: ${face(ctx.systemPrompt?.section)}, systemPrompt.context: ${face(ctx.systemPrompt?.context)}, ` +
          `commands: ${face(ctx.commands)}, commands.register: ${face(ctx.commands?.register)}, ` +
          `llm: ${face(ctx.llm)}, llm.registerAdapter: ${face((ctx.llm as { registerAdapter?: unknown } | undefined)?.registerAdapter)}, ` +
          `tokenMeter: ${face(ctx.tokenMeter)}, logger: ${face(ctx.logger)}, reflect.provide: ${face(ctx.reflect?.provide)} }`,
      )
      zctxDebug(
        `constructor: ctx own keys = ${zctxDebugJson(Object.getOwnPropertyNames(ctx))}; ` +
          `this instanceof shim = ${Object.getPrototypeOf(this).constructor === StructuralServiceShim}; ` +
          `config keys = ${zctxDebugJson(Object.keys(config))}`,
      )
    }
    this.guardBridge = createGuardObserveBridge(ctx.logger)
    this.runtime = {
      logger: ctx.logger,
      tokenMeter: ctx.tokenMeter,
      llm: ctx.llm,
      cleanSampleFloor: this.config.cleanSampleFloor,
      preflightMode: this.config.preflightMode,
      storeFor: (session) => this.storeFor(session),
      validatorConfig: (session) => this.validatorConfig(session),
      adapterHealth: () => ({ ...this.adapterFaceHealth, settled: this.adapterFaceSettled }),
      patchFace: () => ({
        mount: this.patchMountState,
        marker: readPatchMarker(),
        hostFaces: this.patchHostLoaded
          ? (this.patchHost === undefined ? 'unreachable' : 'reachable')
          : 'loading',
        guardObserve: (sessionId: string) => this.guardBridge.summary(sessionId),
      }),
      // P6-E status segment 8: the autoFold face view. When the face is not
      // wired (disabled or a loud gate failed) the hook returns undefined and
      // the segment is skipped; a wired-but-idle session renders the zeroed
      // view with the armed summarizer kind.
      autofoldFace: (session: SessionLike) => {
        const listener = this.autofold
        if (listener === undefined) return undefined
        const summarizer = this.config['autofold.summarizer']
        const state = listener.statusFor(session)
        if (state !== undefined) {
          return {
            summarizer,
            runs: state.runs,
            roundsTotal: state.roundsTotal,
            foldsCommitted: state.foldsCommitted,
            netTokensSaved: state.netTokensSaved,
            deadProbeSticky: state.deadProbeSticky,
            ...(state.lastRun !== undefined ? { lastRun: state.lastRun } : {}),
          }
        }
        return {
          summarizer,
          runs: 0,
          roundsTotal: 0,
          foldsCommitted: 0,
          netTokensSaved: 0,
          deadProbeSticky: false,
        }
      },
    }

    // ZCTX-UI D1: the read-only snapshot source, built from the SAME accessors
    // the folding faces use. It is available even when `enabled=false` so the
    // UI can honestly report "no session / disabled" instead of vanishing.
    this.snapshotSource = createSnapshotSource({
      runtime: this.runtime,
      resolveSession: (id) => this.resolveWatchedSession(id),
      currentSession: () => this.currentSession(),
      windowFor: (session) => this.windowCache.get(session as object),
      // B5-5: thin wrapper over liveSessions for the UI multi-session switcher.
      listSessions: () => {
        const ids: string[] = []
        for (const session of this.liveSessions) {
          const id = (session as { id?: unknown }).id
          if (typeof id === 'string') ids.push(id)
        }
        return ids
      },
      faceHealth: () => this.faceHealth(),
      // ZCTX-AUTOUI: the run-mode display source — the patcher marker mapped to
      // the snapshot's narrow shape (readPatchMarker fails soft inside).
      patchFace: () => {
        const marker = readPatchMarker()
        return marker.state === 'present'
          ? {
              state: marker.state,
              ...(marker.patchSet !== undefined ? { patchSet: marker.patchSet } : {}),
              ...(marker.version !== undefined ? { version: marker.version } : {}),
            }
          : { state: marker.state }
      },
    })

    if (!this.config.enabled) {
      this.patchMountState = 'idle (plugin disabled by config)'
      zctxDebug('constructor: disabled by config — all faces stay unwired')
      ctx.logger?.info?.('dsh-zcontext: disabled by config — staying passive (official compaction remains the hard floor)')
      return
    }
    zctxDebug('constructor: enabled — wiring all faces')
    this.wireSessionFeed()
    this.wireToolFace()
    this.wireGuidanceFace()
    this.wireNudgeFace()
    this.wireCommandFace()
    this.wireAdapterFace()
    this.wirePreflightFace()
    this.wireObserveFace()
    this.wireAutoFoldFace()
    this.wirePatchFace()
    zctxDebug('constructor: all wire*Face calls returned')
    // ZCTX-UI D2/D3: register the four read-only UI routes. registerUiRoutes
    // (via attachUi) ALREADY wires the disposer through ctx.effect (B5-2: single
    // registration, label 'zctx-ui-routes' lives in routes.ts) — do not register
    // a second one here; just invoke attachUi for its side effect.
    try {
      attachUi(ctx as unknown, {
        snapshotFor: (sessionId) => this.snapshotFor(sessionId),
        configValues: () => this.config as unknown as Record<string, unknown>,
        ledgerStats: () => this.ledgerStore?.stats() ?? {
          totalFolds: 0, totalTokensSaved: 0, sessionsCount: 0, lastFoldAt: undefined, schemaVersion: 0,
        },
        desktopLocale: () => this.readDesktopLocale(),
      })
    } catch (error: unknown) {
      zctxDebug(`attachUi: failed (${error instanceof Error ? error.message : String(error)}) — UI surface skipped`)
    }
  }

  /**
   * ZCTX-I18NFIX: the desktop shell's confirmed DSH language (the REAL source
   * of "follow the DSH language" — locale-cache=zh-CN while navigator=en-US on
   * the real device). Fail-soft: any absence/error → undefined → the UI
   * language chain falls back to navigator → default zh. The only IO in this
   * file's locale path; parsing/validation lives in ui/desktop-locale.ts.
   */
  private readDesktopLocale(): string | undefined {
    // Env narrowing only — the IO (and its fail-soft contract, unit-tested
    // against a temp root in desktop-locale.spec) lives in ui/desktop-locale.ts.
    const root = process.env.APPDATA
    if (root === undefined || root === '') return undefined
    return readDesktopLocaleFile(root)
  }

  // -- ZCTX-UI public snapshot + face-health surface (DESIGN §1.2/#2/#4) ------

  /** Read-only process-memory snapshot (thin delegate). Never touches the wire. */
  snapshotFor(sessionId?: string): ZctxSnapshot {
    return this.snapshotSource.snapshotFor(sessionId)
  }

  /**
   * Face-health view (D5): the three-signal tri-state probe over observable
   * wire*Face counters + host capabilities, with a transition-deduping visible
   * sink (stderr). Recomputed on every call — no memoized absence (Z25).
   */
  faceHealth(): FaceHealthView {
    const session = this.currentSession()
    const sessionId = (session as { id?: unknown } | undefined)?.id
    const guardRecords = typeof sessionId === 'string'
      ? (this.guardBridge.summary(sessionId)?.total ?? 0)
      : 0
    // ZCTX-UI P0: probe the host webServer service so the UI can self-diagnose
    // "webServer unavailable → routes not registered" (was silent before).
    let webServerPresent = false
    try {
      const c = this.ctx as unknown as { get?(key: string): unknown; webServer?: unknown }
      const candidate = c?.get?.('webServer') ?? c?.webServer
      webServerPresent = candidate !== undefined && candidate !== null
        && typeof (candidate as { register?: unknown }).register === 'function'
    } catch {
      webServerPresent = false
    }
    return detectFaceActivation(this.ctx, {
      toolFaceRegistered: this.toolFaceRegistered,
      toolFaceBuilt: this.toolFaceBuilt,
      toolFaceInRegistry: zctxToolsInRegistry(this.ctx.tools),
      guidanceRegistered: this.guidanceRegistered,
      observeWired: this.observe !== undefined,
      guardBridgePresent: this.guardBridge !== undefined,
      guardRecordsSeen: guardRecords,
      webServerPresent,
    }, this.faceSink)
  }

  // -- face wiring -----------------------------------------------------------

  /** session/event feed: maintain live stores + warm the window cache. @internal */
  private wireSessionFeed(): void {
    const { ctx } = this
    if (typeof ctx.on !== 'function') {
      zctxDebug('wireSessionFeed: SKIP — ctx.on unavailable')
      ctx.logger?.warn?.('dsh-zcontext: ctx.on unavailable — session feed face skipped (stores attach lazily on first use)')
      return
    }
    zctxDebug('wireSessionFeed: ctx.on available — registering session/created|disposed|event listeners')
    ctx.on('session/created', (session: unknown) => {
      this.liveSessions.add(session as object)
      void this.warmWindow(session as SessionLike)
    })
    ctx.on('session/disposed', (session: unknown) => {
      this.liveSessions.delete(session as object)
      // The observe listener and the guard-observe bridge keep per-session
      // state keyed by session ID (process memory); a disposed session's
      // entry must not leak past the session's lifetime (its store dies with
      // the WeakMap key anyway).
      const id = (session as { id?: unknown }).id
      if (typeof id === 'string') {
        this.observe?.forgetSession(id)
        this.guardBridge.forgetSession(id)
      }
    })
    ctx.on('session/event', (session: unknown, event: unknown) => {
      // P3 HF-05: the outer layer used to read `event.type` unguarded — a
      // null/non-object event (host contract violation) threw HERE, before
      // store.onEvent's own guard could run; the host's per-listener
      // containment turned that into log noise on every delivery. Degrade
      // honestly: a malformed event feeds nothing.
      if (event === null || typeof event !== 'object') return
      const s = session as SessionLike
      const store = this.stores.get(s)
      if (store !== undefined) store.onEvent(s, event as SessionEventLike)
      if ((event as SessionEventLike).type === 'assistant/message') {
        void this.warmWindow(s)
      }
      // P6-C: the patched base-context chain's log-only guard-observe
      // records feed the bridge (observe-only; inert when the patch is
      // absent — the event type is never appended then). The consume call is
      // fail-soft inside the bridge; the firehose never sees a throw.
      if (this.config['patch.guardObserveEvents'] && (event as SessionEventLike).type === 'cache/guard-observe') {
        const id = (s as { id?: unknown }).id
        if (typeof id === 'string') this.guardBridge.consume(id, event as { seq?: unknown; data?: unknown })
      }
    })
  }

  /** The four zctx tools (defineTool-wrapped; S8: no isConcurrencySafe). @internal */
  private wireToolFace(): void {
    const { ctx } = this
    if (typeof ctx.tools?.register !== 'function') {
      zctxDebug(`wireToolFace: SKIP — ctx.tools.register unavailable (tools=${typeof ctx.tools}, register=${typeof ctx.tools?.register})`)
      ctx.logger?.warn?.('dsh-zcontext: tools service unavailable — tool face skipped')
      return
    }
    const defineTool = resolveDefineTool()
    let built = 0
    let registered = 0
    // P3 HF-15: the official tools.register has multiple throw paths (output
    // shape, assertSupportedJsonSchema, reserved names — tools/src/index.ts:
    // 1069-1093). Absence AND throw are both degrade-to-skip now: the plugin
    // never breaks boot on a registration refusal, it logs and continues.
    for (const definition of buildZctxTools(defineTool, this.runtime)) {
      built += 1
      this.toolFaceBuilt += 1 // ZCTX-UI face probe counter (additive, no semantic change)
      try {
        ctx.tools.register(definition)
        registered += 1
        this.toolFaceRegistered += 1 // ZCTX-UI face probe counter
        zctxDebug(`wireToolFace: register OK — ${(definition as { name?: unknown }).name}`)
      } catch (error: unknown) {
        const name = (definition as { name?: unknown }).name
        zctxDebug(`wireToolFace: register REFUSED "${String(name)}" — ${error instanceof Error ? error.message : String(error)}`)
        ctx.logger?.warn?.(
          `dsh-zcontext: tools.register refused "${String(name)}" (${error instanceof Error ? error.message : String(error)}) — tool face degraded, boot continues`,
        )
      }
    }
    zctxDebug(`wireToolFace: done — built ${built}, registered ${registered}`)
  }

  /** The static byte-stable guidance section (S10: never sets complete). @internal */
  private wireGuidanceFace(): void {
    const { ctx } = this
    if (typeof ctx.systemPrompt?.section !== 'function') {
      zctxDebug(`wireGuidanceFace: SKIP — systemPrompt.section unavailable (systemPrompt=${typeof ctx.systemPrompt}, section=${typeof ctx.systemPrompt?.section})`)
      ctx.logger?.warn?.('dsh-zcontext: systemPrompt.section unavailable — guidance face skipped')
      return
    }
    // P3 HF-15: register-time throw degrades to skip (same contract as the
    // absence check above — "缺席/抛错双态都降级").
    try {
      ctx.systemPrompt.section(buildGuidanceSection())
      this.guidanceRegistered = true // ZCTX-UI face probe counter (additive, no semantic change)
      zctxDebug('wireGuidanceFace: systemPrompt.section OK — guidance registered')
    } catch (error: unknown) {
      zctxDebug(`wireGuidanceFace: REFUSED — ${error instanceof Error ? error.message : String(error)}`)
      ctx.logger?.warn?.(
        `dsh-zcontext: systemPrompt.section refused the guidance face (${error instanceof Error ? error.message : String(error)}) — guidance skipped, boot continues`,
      )
    }
  }

  /** The threshold nudge context with required: true (B2). @internal */
  private wireNudgeFace(): void {
    const { ctx } = this
    if (typeof ctx.systemPrompt?.context !== 'function') {
      zctxDebug(`wireNudgeFace: SKIP — systemPrompt.context unavailable (context=${typeof ctx.systemPrompt?.context})`)
      ctx.logger?.warn?.('dsh-zcontext: systemPrompt.context unavailable — nudge face skipped')
      return
    }
    // P3 HF-15: register-time throw degrades to skip (same contract as the
    // absence check above — "缺席/抛错双态都降级").
    try {
      ctx.systemPrompt.context({
        name: NUDGE_CONTEXT_NAME,
        order: NUDGE_CONTEXT_ORDER,
        interpolate: false,
        required: true,
        // Official PromptContext.text contract: the provider receives the
        // assembly's AssembleContext (system-prompt/src/index.ts:85).
        text: (assembly: AssembleContextLike) => this.nudgeProvider(assembly),
      })
      zctxDebug('wireNudgeFace: systemPrompt.context OK — nudge registered (required: true)')
    } catch (error: unknown) {
      zctxDebug(`wireNudgeFace: REFUSED — ${error instanceof Error ? error.message : String(error)}`)
      ctx.logger?.warn?.(
        `dsh-zcontext: systemPrompt.context refused the nudge face (${error instanceof Error ? error.message : String(error)}) — nudge skipped, boot continues`,
      )
    }
  }

  /** The /zctx command. @internal */
  private wireCommandFace(): void {
    const { ctx } = this
    if (typeof ctx.commands?.register !== 'function') {
      zctxDebug(`wireCommandFace: SKIP — commands.register unavailable (commands=${typeof ctx.commands}, register=${typeof ctx.commands?.register})`)
      ctx.logger?.warn?.('dsh-zcontext: commands service unavailable — command face skipped')
      return
    }
    // P3 HF-15: register-time throw degrades to skip (same contract as the
    // absence check above — "缺席/抛错双态都降级").
    try {
      ctx.commands.register(buildZctxCommand(this.runtime))
      zctxDebug('wireCommandFace: commands.register OK — /zctx registered')
    } catch (error: unknown) {
      zctxDebug(`wireCommandFace: REFUSED — ${error instanceof Error ? error.message : String(error)}`)
      ctx.logger?.warn?.(
        `dsh-zcontext: commands.register refused the /zctx command (${error instanceof Error ? error.message : String(error)}) — command face skipped, boot continues`,
      )
    }
  }

  /**
   * The S1 preflight face (v0.2.0 V4, task card products 1-2;
   * RES-adapter-route §11b S1): a SECOND llm/stream waterfall listener that
   * estimates the request's context before the wire and, in enforce mode
   * only, short-circuits a hit with the official CONTEXT_WINDOW_EXCEEDED
   * finish (the official compaction overflow recovery chain owns the retry).
   *
   * Registered BEFORE the observe listener so it composes OUTERMOST (cordis
   * waterfall = outermost-first, vendor/cordis/src/events.ts:221-236): an
   * enforce short-circuit must suppress the entire downstream chain — no
   * adapter dispatch, no wire request, no observation cost. In observe mode
   * it calls next() like any listener and the calibration ledger (product 3)
   * builds.
   *
   * REDLINE R2: enforce is unreachable under the default configuration —
   * preflightMode defaults to 'observe' and only an explicit user setting
   * turns it on (pinned by test). REDLINE R3: the listener's deps carry NO
   * llm runtime — the ctx.llm.stream self-call is structurally unreachable.
   *
   * Same capability-probe discipline as the other faces: 'off' logs info,
   * a missing capability logs warn, and neither ever breaks boot.
   * @internal
   */
  private wirePreflightFace(): void {
    const { ctx } = this
    const mode = this.config.preflightMode
    if (mode === 'off') {
      ctx.logger?.info?.('dsh-zcontext: preflight face disabled by config (preflightMode=off)')
      return
    }
    if (mode !== 'observe' && mode !== 'enforce' && mode !== 'auto') {
      // P3 HF-11: an illegal mode (e.g. a 'enforcae' typo) used to run
      // silently as observe — warn-once (symmetric with the margin
      // warn-once in preflight.ts), then continue in the observe fallback.
      zctxDebug(`wirePreflightFace: illegal preflightMode "${String(mode)}" — running as observe (warn-once)`)
      ctx.logger?.warn?.(
        `dsh-zcontext: preflightMode "${String(mode)}" is not one of 'off'|'observe'|'enforce'|'auto' — running as observe (warn-once)`,
      )
    }
    if (typeof ctx.on !== 'function') {
      zctxDebug('wirePreflightFace: SKIP — ctx.on unavailable')
      ctx.logger?.warn?.('dsh-zcontext: ctx.on unavailable — preflight face skipped (no bus to register the llm/stream listener on)')
      return
    }
    if (ctx.llm === undefined) {
      zctxDebug('wirePreflightFace: SKIP — ctx.llm undefined')
      ctx.logger?.warn?.('dsh-zcontext: llm service unavailable — preflight face skipped (estimation rides the llm/stream waterfall)')
      return
    }
    zctxDebug(`wirePreflightFace: registering llm/stream listener (mode=${mode})`)
    const llm = ctx.llm
    // Capture the optional helper members once (capability-probed, `this`
    // bound to the runtime) so the deps surface carries exactly the narrow
    // functions and nothing else (R3).
    const fileText = typeof llm.fileRequestText === 'function' ? llm.fileRequestText.bind(llm) : undefined
    const imagePricing =
      typeof llm.imageRequestPricing === 'function' ? llm.imageRequestPricing.bind(llm) : undefined
    const listener = new PreflightListener({
      mode,
      marginRatio: this.config.preflightMarginRatio,
      resolveSession: (sessionId) => this.resolveWatchedSession(sessionId),
      storeFor: (session) => this.storeFor(session as SessionLike),
      // Official ModelInfo (context window source F6.2 + image gating
      // modalities); failures degrade inside the listener (bounded cache).
      resolveModelInfo: async (provider, model) => llm.resolveModelInfo(provider, model),
      // Adapter-dispatch-identical file handle text (F3.4) when the host
      // exposes it; absent → the projection's default resolver.
      fileRequestText: fileText,
      // Per-route image pricing (card: 计价 path); absent → constant reserve.
      imageRequestPricing: imagePricing,
      logger: ctx.logger,
    })
    this.preflight = listener
    ctx.on('llm/stream', listener.onStream)
  }

  /**
   * The S2 adapter face (v0.2.0 V5, task card product 1; RES-adapter-route
   * §11b 形态二): builds the zctx adapters over the fail-soft-loaded host
   * faces and registers them with the llm runtime
   * (`ctx.llm.registerAdapter`, F1.1 all-or-nothing; DUPLICATE_ADAPTER on any
   * route collision → the OFFICIAL conflict precedent applies — keep the
   * old route + error log, llm-pi-ai:310-316 — boot unaffected).
   *
   * Face gates, each honest and none boot-breaking (五面降级先例), in gate
   * order:
   *   - no providers declared (absent/empty section) → info, zero routes
   *     (legal keep-alive, F1.4).
   *   - llm runtime without registerAdapter → warn, skipped.
   *   - config violations → the CONSTRUCTION fail-loud error (complete
   *     violation list, providers.ts) lands in a warn log, skipped — the
   *     adapter contract is fail-loud while boot stays fail-soft. This gate
   *     runs BEFORE the reachability gate (R5 V5-4): validation is pure, so
   *     a misconfigured section reports even when the host lib is absent.
   *   - host lib / pi-ai unreachable (faces undefined) → info, skipped —
   *     the card constraint "宿主不可达→adapter 面整体不注册（fail-soft）".
   *
   * The host faces load asynchronously, so the registration completes as a
   * fire-and-forget continuation after the synchronous constructor returns
   * (the warmWindow precedent); every failure inside logs and never throws.
   * @internal
   */
  private wireAdapterFace(): void {
    const { ctx } = this
    const declared = this.config.providers ?? []
    if (declared.length === 0) {
      zctxDebug('wireAdapterFace: SKIP — no providers declared (legal keep-alive)')
      ctx.logger?.info?.('dsh-zcontext: adapter face: no providers declared — zero routes registered (declare zctx providers under the "providers" settings section)')
      this.adapterFaceHealth = { state: 'off (no providers declared)', routes: [] }
      return
    }
    if (ctx.llm === undefined || typeof ctx.llm.registerAdapter !== 'function') {
      zctxDebug(`wireAdapterFace: SKIP — llm runtime without registerAdapter (llm=${typeof ctx.llm})`)
      ctx.logger?.warn?.('dsh-zcontext: llm runtime without registerAdapter — adapter face skipped')
      this.adapterFaceHealth = { state: 'skipped (llm runtime without registerAdapter)', routes: [] }
      return
    }
    const registerAdapter = ctx.llm.registerAdapter.bind(ctx.llm)
    const registerDirectory = typeof ctx.llm.registerConfigurableProviders === 'function'
      ? ctx.llm.registerConfigurableProviders.bind(ctx.llm)
      : undefined
    const logger = ctx.logger
    const settingsNs = SERVICE_NAME
    this.adapterRegistration = (async () => {
      this.adapterFaceSettled = false
      try {
        // R5 V5-4: config validation runs BEFORE the host reachability gate —
        // the resolution is pure (the protocol union with a builtin fallback),
        // so a misconfigured providers section reports its COMPLETE violation
        // list even on installs where the host lib is absent. The violation
        // log must not depend on whether the host happens to be loadable.
        const { protocols, source } = await loadSupportedProtocols()
        if (source === 'builtin') {
          logger?.info?.('dsh-zcontext: the official supportedProtocols() union is unreachable — validating families against the builtin protocol list')
        }
        let resolved: readonly ResolvedZctxProvider[]
        try {
          resolved = assertZctxProvidersResolvable({ providers: declared }, protocols)
        } catch (error: unknown) {
          // Fail-loud at the adapter contract: the COMPLETE violation list
          // reaches the log; boot continues without the face.
          logger?.warn?.(error instanceof Error ? error.message : String(error))
          this.adapterFaceHealth = { state: 'skipped (config violations)', routes: [] }
          return
        }
        const faces = await loadAdapterFaces()
        if (faces === undefined) {
          logger?.info?.('dsh-zcontext: adapter face skipped — @deepseek-ai/dsh-llm or @earendil-works/pi-ai is not reachable from this install (fail-soft; boot unaffected)')
          this.adapterFaceHealth = { state: 'skipped (host lib unreachable)', routes: [] }
          return
        }
        const ZctxAdapter = createZctxAdapterClass(faces.host.LlmAdapter)
        const adapter = new ZctxAdapter({
          host: faces.host,
          piAi: faces.piAi,
          mapping: faces.mapping,
          providers: resolved,
          logger,
          // The wire-domain ledger sink (V5 product 4): session-bound zctx
          // requests land in the per-session store's wire ledger (plan §3
          // dual-domain coverage note lives on the WireSnapshot record).
          wireSink: (snapshot) => this.absorbWireSnapshot(snapshot),
        })
        const routes = resolved.map((provider) => provider.route)
        const registration = registerAdapter(routes, adapter)
        logger?.info?.(
          `dsh-zcontext: adapter face registered ${routes.join(', ')} (mapping: ${faces.mapping.source})`,
        )
        this.adapterFaceHealth = { state: 'registered', routes, mappingSource: faces.mapping.source }
        void registration

        // Minimal directory (product 7; U1 SKIP → VISIBILITY-ONLY): the
        // Models page mounts our namespace (the volatile providers section is
        // the load-bearing anchor) and shows each route's row + credential
        // badge + error field, but PAGE EDITING IS NOT AVAILABLE for a third-
        // party settingsNs (ProviderEditor.layoutOf gates unknown layouts,
        // U1 §3) — the configuration authority is the profile overlay patch
        // (handwritten config), which the README documents. settingsPath is
        // POSITIONAL into the providers array (config order = declaration
        // order; the S2 config is static per boot, so the binding cannot
        // drift mid-boot).
        if (registerDirectory === undefined) {
          logger?.warn?.('dsh-zcontext: llm runtime without registerConfigurableProviders — directory face skipped (adapter registration stands)')
          return
        }
        try {
          const entries = resolved.map((provider, index) => ({
            provider: provider.route,
            displayName: provider.displayName,
            settingsNs,
            settingsPath: ['providers', String(index)],
            declared: true,
          }))
          const directory = registerDirectory(entries)
          logger?.info?.(`dsh-zcontext: directory face registered ${entries.length} configurable provider(s) (visibility-only — page editing unavailable per the U1 probe; config authority: profile overlay patch)`)
          void directory
        } catch (error: unknown) {
          // DUPLICATE_DIRECTORY / INVALID_DIRECTORY refusal (all-or-nothing,
          // F1.6): the official precedent keeps the current directory and
          // logs — the adapter registration above STANDS.
          logger?.warn?.(
            `dsh-zcontext: directory registration refused (${error instanceof Error ? error.message : String(error)}); the adapter registration stands`,
          )
        }
      } catch (error: unknown) {
        logger?.warn?.(
          `dsh-zcontext: adapter face registration failed (${error instanceof Error ? error.message : String(error)}); boot continues without it`,
        )
        this.adapterFaceHealth = { state: 'failed (registration threw)', routes: [] }
      } finally {
        this.adapterFaceSettled = true
      }
    })()
  }

  /**
   * The P4 patch-bridge face (external app.asar patch receiver, plan §3
   * 补丁连接设计): arms `globalThis.__zctxPatch__.wireOptions` so the ONE-LINE
   * forwarding stub the external patcher inserted into the OFFICIAL PiAiAdapter
   * (patcher/zctx-patch.mjs, inserted before the adapter's explicit
   * `headers:`/`signal:` keys) reaches the same wire ledger the plugin's own
   * adapter uses. Every face is OPTIONAL and none boot-breaking:
   *   - plugin disabled → not armed (the stub evaluates to {} — stock behavior),
   *   - host faces unreachable → wireOptions degrades to {} per request,
   *   - unwatched/unattributable requests → {} (session-bound wire coverage only).
   * The mount needs NO ctx service access (no inject entry; R3 untouched) and
   * the stub's placement guarantees it can never clobber the official
   * headers/signal face.
   * @internal
   */
  private wirePatchFace(): void {
    try {
      const { mountState } = mountPatchBridge({
        logger: this.ctx.logger,
        resolveWatchedSession: (sessionId) => this.resolveWatchedSession(sessionId),
        sink: (snapshot: WireSnapshot) => this.absorbWireSnapshot(snapshot),
        hostFace: () => this.patchHost,
      })
      this.patchMountState = mountState
    } catch (error) {
      this.patchMountState = `idle (mount failed: ${error instanceof Error ? error.message : String(error)})`
      this.ctx.logger?.warn?.(`dsh-zcontext: patch bridge mount failed (${error instanceof Error ? error.message : String(error)}) — the patched stub stays zero-op`)
      return
    }
    // Lazy host faces for the attribution headers (memoized loader; failures
    // degrade to undefined inside the loader and here). The adapter face may
    // never have loaded them (no providers declared) — the patch bridge needs
    // them independently because official-route requests flow regardless.
    void loadAdapterFaces()
      .then((faces) => {
        this.patchHost = faces?.host
        this.patchHostLoaded = true
        if (faces === undefined) {
          this.ctx.logger?.info?.('dsh-zcontext: patch bridge armed — host llm face unreachable, wire records carry hashes without attribution headers')
        }
      })
      .catch((error: unknown) => {
        this.patchHost = undefined
        this.patchHostLoaded = true
        this.ctx.logger?.warn?.(`dsh-zcontext: patch bridge host-face load failed (${error instanceof Error ? error.message : String(error)}) — wire records carry hashes without attribution headers`)
      })
    this.ctx.logger?.info?.(`dsh-zcontext: patch bridge armed (globalThis.${'__zctxPatch__'}.wireOptions) — waits for the external app.asar patch; without the patch this mount is inert`)
  }

  /**
   * The llm/stream observe face (v0.2.0 V2): a strictly read-only waterfall
   * listener whose per-attempt request snapshots + prefix-break records land
   * in the per-session store's process-memory ledgers (the store's
   * absorbRequestSnapshot / absorbCapturedAttemptUsage receive ports).
   *
   * Same capability-probe discipline as the five faces above: a deliberate
   * config switch logs info, a missing capability logs warn, and neither
   * ever breaks boot. The face needs BOTH the event bus (the registration
   * surface — official hosts register via `ctx.on('llm/stream', …)`, see the
   * llm Events declaration at llm/src/index.ts:76-78) AND the llm runtime
   * (the waterfall owner: without it no `llm/stream` event ever fires).
   * @internal
   */
  private wireObserveFace(): void {
    const { ctx } = this
    if (!this.config['observe.enabled']) {
      zctxDebug('wireObserveFace: SKIP — disabled by config (observe.enabled=false)')
      ctx.logger?.info?.('dsh-zcontext: observe face disabled by config (observe.enabled=false)')
      return
    }
    if (typeof ctx.on !== 'function') {
      zctxDebug('wireObserveFace: SKIP — ctx.on unavailable')
      ctx.logger?.warn?.('dsh-zcontext: ctx.on unavailable — observe face skipped (no bus to register the llm/stream listener on)')
      return
    }
    if (ctx.llm === undefined) {
      zctxDebug('wireObserveFace: SKIP — ctx.llm undefined')
      ctx.logger?.warn?.('dsh-zcontext: llm service unavailable — observe face skipped (cache observation rides the llm/stream waterfall)')
      return
    }
    zctxDebug('wireObserveFace: registering llm/stream listener')
    const llm = ctx.llm
    const listener = new ObserveListener({
      resolveSession: (sessionId) => this.resolveWatchedSession(sessionId),
      // The per-session store registry is the single store authority: a
      // watched session's store is created lazily (the attach scan rebuilds
      // the header chain + reset ledger from history), so the snapshot and
      // exemption-window semantics hold from the FIRST observed request.
      storeFor: (session): ObserveStoreAccess | undefined => this.storeFor(session as SessionLike),
      // Official ModelInfo (modalities / toolUpdate capability) passes
      // through for the projection gating; failures degrade inside the
      // listener (cached undefined, warn-once sink discipline).
      resolveModelInfo: async (provider, model) => llm.resolveModelInfo(provider, model),
      logger: ctx.logger,
      attemptCapture: this.config['observe.attemptCapture'],
    })
    this.observe = listener
    ctx.on('llm/stream', listener.onStream)
  }

  /**
   * The observe listener's watched-session resolution (criterion 3): a
   * session ID maps to its live session object when the plugin saw the
   * session through the feed (official Session carries `id: SessionId`,
   * core/session/src/index.ts:420, and the agent loop fills
   * GenerateOptions.sessionId from it — agent-loop/src/agent.ts:718).
   * Unseen/disposed IDs resolve undefined → not watched.
   * @internal
   */
  private resolveWatchedSession(sessionId: string): SessionLike | undefined {
    for (const session of this.liveSessions) {
      const id = (session as { id?: unknown }).id
      if (typeof id === 'string' && id === sessionId) return session as SessionLike
    }
    return undefined
  }

  /**
   * The P6-E autoFold face (v0.3, task card product 1; RES-bc §9.1 MUST 5):
   * the third llm/stream waterfall listener — server-initiated folding on a
   * V4 trigger hit. Gates, each honest and none boot-breaking:
   *   - autofold.enabled=false (DEFAULT) → info, nothing registered (v0.3
   *     explicit opt-in, card: 校准后转默认).
   *   - ctx.on / llm runtime / llm.stream unavailable → warn, skipped (the
   *     compaction supply needs the official one-shot stream channel).
   *   - autofold.summarizer illegal → warn LOUD, skipped — never silently
   *     mapped to another supply (bc R9: invalid settings fail loudly).
   *   - summarizer='external' with an empty url/model → warn LOUD, skipped
   *     (same fail-loud discipline; the user asked for THAT supply).
   *   - preflightMode='enforce' → the preflight listener is OUTERMOST and
   *     short-circuits before this face runs; warn the precedence fact.
   *
   * 防反馈环 (bc F2.20 + compress.ts:927-929 同型): after a fold-committing
   * run the onFoldCommitted hook clears the nudge baseline (lastPressure)
   * for the session, re-basing the threshold state machine on the post-fold
   * reality. The summary calls themselves are purpose-marked and exempt from
   * every listener + the session log (autofold.ts R3 variant ruling).
   * @internal
   */
  private wireAutoFoldFace(): void {
    const { ctx } = this
    if (!this.config['autofold.enabled']) {
      zctxDebug('wireAutoFoldFace: SKIP — disabled by config (autofold.enabled=false)')
      ctx.logger?.info?.('dsh-zcontext: autofold face disabled by config (autofold.enabled=false; explicit opt-in only)')
      return
    }
    const kind = parseSummarizerKind(this.config['autofold.summarizer'])
    if (kind === undefined) {
      zctxDebug(`wireAutoFoldFace: illegal summarizer "${String(this.config['autofold.summarizer'])}" — face skipped (fail-loud)`)
      ctx.logger?.warn?.(
        `dsh-zcontext: autofold.summarizer "${String(this.config['autofold.summarizer'])}" is not one of 'compaction'|'external'|'digest' — autofold face skipped (fail-loud: no silent supply fallback)`,
      )
      return
    }
    const chainConfig = {
      maxRounds: resolveBudgetField(this.config['autofold.maxRounds'], configDefaults['autofold.maxRounds']),
      maxBatch: resolveBudgetField(this.config['autofold.maxBatch'], configDefaults['autofold.maxBatch']),
      maxSummaryOutputTokens: resolveBudgetField(
        this.config['autofold.maxSummaryOutputTokens'],
        configDefaults['autofold.maxSummaryOutputTokens'],
      ),
      summarizer: kind,
    }
    if (typeof ctx.on !== 'function') {
      zctxDebug('wireAutoFoldFace: SKIP — ctx.on unavailable')
      ctx.logger?.warn?.('dsh-zcontext: ctx.on unavailable — autofold face skipped (no bus to register the llm/stream listener on)')
      return
    }
    if (ctx.llm === undefined) {
      zctxDebug('wireAutoFoldFace: SKIP — ctx.llm undefined')
      ctx.logger?.warn?.('dsh-zcontext: llm service unavailable — autofold face skipped (the summary supply rides the llm runtime)')
      return
    }
    const llm = ctx.llm
    let supply
    if (kind === 'compaction') {
      if (typeof llm.stream !== 'function') {
        zctxDebug('wireAutoFoldFace: SKIP — llm runtime without stream (compaction supply unconstructible)')
        ctx.logger?.warn?.('dsh-zcontext: llm runtime without ctx.llm.stream — autofold face skipped (the compaction summary supply needs the official one-shot stream channel)')
        return
      }
      const stream = llm.stream.bind(llm)
      supply = createCompactionSupply(
        { stream: (options) => stream(options) },
        chainConfig.maxSummaryOutputTokens,
      )
    } else if (kind === 'external') {
      const url = this.config['autofold.external.url']
      const model = this.config['autofold.external.model']
      if (url === '' || model === '') {
        zctxDebug('wireAutoFoldFace: SKIP — summarizer=external with empty url/model (fail-loud)')
        ctx.logger?.warn?.(
          'dsh-zcontext: autofold.summarizer=external requires autofold.external.url and autofold.external.model — autofold face skipped (fail-loud: no silent supply fallback)',
        )
        return
      }
      // P6D2E-R3: a configured apiKeyEnv whose environment variable is
      // missing/empty used to be silent — the remote 401 was the only signal.
      // Warn at wire time; the face STAYS enabled (missing credentials are a
      // degradation-chain condition, not a misconfiguration of the supply
      // itself — fail-loud, not fail-skip).
      const apiKeyEnv = this.config['autofold.external.apiKeyEnv']
      if (apiKeyEnv.length > 0 && (process.env[apiKeyEnv] ?? '') === '') {
        zctxDebug(`wireAutoFoldFace: external apiKeyEnv "${apiKeyEnv}" configured but the environment variable is missing/empty — summary requests will go out WITHOUT credentials`)
        ctx.logger?.warn?.(
          `dsh-zcontext: autofold.external.apiKeyEnv "${apiKeyEnv}" is configured but the environment variable is missing/empty — external summary requests go out WITHOUT credentials (the remote 401 would be the only signal); the face stays enabled because missing credentials feed the degradation chain, they are not a supply misconfiguration`,
        )
      }
      supply = createExternalSupply({
        url,
        model,
        apiKeyEnv,
        maxTokens: chainConfig.maxSummaryOutputTokens,
      })
    } // 'digest' → supply stays undefined (the CPU-only digest path)
    if (this.config.preflightMode === 'enforce') {
      zctxDebug('wireAutoFoldFace: enforce precedence — the outermost preflight listener short-circuits before this face runs')
      ctx.logger?.warn?.(
        'dsh-zcontext: preflightMode=enforce short-circuits hits BEFORE the autofold face (outermost listener) — autofold will not fire on enforce short-circuits; prefer preflightMode=observe with autofold.enabled',
      )
    }
    zctxDebug(`wireAutoFoldFace: registering llm/stream listener (summarizer=${kind})`)
    const listener = new AutoFoldListener({
      summarizer: kind,
      marginRatio: this.config.preflightMarginRatio,
      chain: chainConfig,
      ...(supply !== undefined ? { supply } : {}),
      resolveSession: (sessionId) => this.resolveWatchedSession(sessionId),
      storeFor: (session) => this.storeFor(session as SessionLike),
      validatorConfig: (session) => this.validatorConfig(session as SessionLike),
      // Official ModelInfo (window source F6.2 + image gating); failures
      // degrade inside the listener (bounded cache).
      resolveModelInfo: async (provider, model) => llm.resolveModelInfo(provider, model),
      ...(typeof llm.fileRequestText === 'function'
        ? { fileRequestText: (ref: unknown) => llm.fileRequestText?.(ref) }
        : {}),
      ...(typeof llm.imageRequestPricing === 'function'
        ? { imageRequestPricing: (provider: string, model: string) => llm.imageRequestPricing?.(provider, model) }
        : {}),
      // 防反馈环: clear the nudge baseline after a fold-committing run.
      onFoldCommitted: (session) => {
        this.lastPressure.delete(session as object)
        zctxDebug('autoFold committed folds — nudge baseline cleared (bc compress.ts:927-929 同型)')
      },
      logger: ctx.logger,
    })
    this.autofold = listener
    ctx.on('llm/stream', listener.onStream)
    ctx.logger?.info?.(
      `dsh-zcontext: autofold face armed (summarizer=${kind}, maxRounds=${chainConfig.maxRounds}, maxBatch=${chainConfig.maxBatch}, output cap ${chainConfig.maxSummaryOutputTokens}) — the server folds on a V4 trigger hit without waiting for a model tool call`,
    )
  }

  /**
   * The single wire-ledger receive port for BOTH wire producers (the S2
   * adapter's wireSink and the P4 patch bridge): session-bound records land
   * in the per-session store; unwatched sessions are dropped (the wire
   * domain covers session-bound requests only — the adapter/wire.ts rule).
   * @internal
   */
  private absorbWireSnapshot(snapshot: WireSnapshot): void {
    const session = this.resolveWatchedSession(snapshot.sessionId)
    if (session === undefined) return
    this.storeFor(session).absorbWireSnapshot(snapshot)
  }

  // -- runtime internals -----------------------------------------------------

  /** Per-session store registry: lazy create + attach (resume-restore scan). @internal */
  private storeFor(session: SessionLike): FoldStore {
    let store = this.stores.get(session as object)
    if (store === undefined) {
      store = new FoldStore()
      store.attach(session)
      // V3 config-owned thresholds + injected faces (never hardcoded):
      // the attribution time-window fallback (§Q4.2 rule 4) and the
      // meter-anchor interface for the `meterAnchored` semi path (§Q7.2
      // rule 2b — through INJECTION, the store stays host-import-free).
      store.setAttributionTimeWindowMs(this.config.attributionTimeWindowMs)
      store.setMeterAnchor(this.meterAnchorFor(session))
      // ZCTX-POLISH W1: durable-ledger sink (SQLite via node:sqlite, fail-soft).
      store.setLedgerSink(this.ledgerSink)
      this.stores.set(session as object, store)
    }
    return store
  }

  /**
   * The V3 meter-anchor interface over the official tokenMeter (§Q7.2 rule
   * 2b): for the request that produced the message at `seq`, the input-side
   * anchor is the summed route-priced tokens of the surface nodes positioned
   * BEFORE the message's own node (official TokenMeasurement.nodes,
   * token-meter/src/types.ts:31-56). Unavailable faces (no meter, no node
   * projection, node not on the current surface, non-positive sum, meter
   * fault) report undefined so the record stays honestly 'estimated'.
   * @internal
   */
  private meterAnchorFor(session: SessionLike): MeterAnchorLike | undefined {
    const meter = this.runtime.tokenMeter
    if (meter === undefined || typeof meter.measure !== 'function') return undefined
    return {
      inputAnchor: (seq: number): number | undefined => {
        try {
          const measurement = meter.measure(session)
          const nodes = measurement.nodes
          if (nodes === undefined) return undefined
          const index = nodes.findIndex((node) => node.seq === seq)
          if (index <= 0) return undefined // not on the surface, or nothing before it
          let sum = 0
          for (let i = 0; i < index; i += 1) sum += nodes[i]?.tokens ?? 0
          return Number.isFinite(sum) && sum > 0 ? sum : undefined
        } catch {
          return undefined
        }
      },
    }
  }

  /** Validator config for one session (context window from the cache when known). @internal */
  private validatorConfig(session: SessionLike): ValidatorConfig {
    const window = this.windowCache.get(session as object)
    // P3 SM-05 clamp (single funnel for every config source — host schema,
    // fail-soft shim, direct constructor): the config schema pins SHAPE and
    // finiteness only, so extreme values used to silently flip guards off or
    // into conservative DoS. Clamped to the honest domains here:
    //   - token counts ≥ 0 (a negative keepRecent* used to disable tail
    //     protection entirely; 0 is the documented "disabled" value),
    //   - 0 < maxFoldFraction ≤ 1 (≤0 rejected every fold; >1 is meaningless),
    //   - summaryFloor ≤ summaryCeiling (an inverted band rejected EVERY
    //     summary — swapped back into a sane band),
    //   - netShrinkTolerance ≥ 1 (≤0 made the net-shrink gate reject all).
    const config = this.config
    const clampNonNegative = (value: number): number =>
      Number.isFinite(value) && value >= 0 ? value : 0
    const maxFoldFraction = Number.isFinite(config.maxFoldFraction) && config.maxFoldFraction > 0
      ? Math.min(config.maxFoldFraction, 1)
      : configDefaults.maxFoldFraction
    const summaryFloorChars = clampNonNegative(config.summaryFloorChars)
    const summaryCeilingChars = clampNonNegative(config.summaryCeilingChars)
    const [floor, ceiling] = summaryFloorChars <= summaryCeilingChars
      ? [summaryFloorChars, summaryCeilingChars]
      : [summaryCeilingChars, summaryFloorChars]
    return {
      keepRecentMessages: 0,
      keepRecentTokens: clampNonNegative(config.keepRecentTokens),
      protectionFloorTokens: clampNonNegative(config.protectionFloorTokens),
      minFoldableTokens: clampNonNegative(config.minFoldableTokens),
      maxFoldFraction,
      summaryFloorChars: floor,
      summaryCeilingChars: ceiling,
      netShrinkTolerance: Number.isFinite(config.netShrinkTolerance) && config.netShrinkTolerance >= 1
        ? config.netShrinkTolerance
        : 1,
      ...(window !== undefined ? { contextWindow: window } : {}),
    }
  }

  /**
   * Resolve and cache the routed model's context window (fire-and-forget;
   * failures degrade honestly — one warn per plugin, never per request).
   */
  private async warmWindow(session: SessionLike): Promise<void> {
    if (this.windowCache.has(session as object)) return
    const llm = this.runtime.llm
    if (llm === undefined || typeof llm.resolveModelInfo !== 'function') return
    const routed = routedRequestTarget(session)
    if (routed === undefined) return
    try {
      const info = await llm.resolveModelInfo(routed.provider, routed.model)
      const window = info?.context?.contextWindow
      if (typeof window === 'number' && Number.isFinite(window) && window > 0) {
        this.windowCache.set(session as object, window)
      }
    } catch (error: unknown) {
      if (!this.warnedWindowFailure) {
        this.warnedWindowFailure = true
        this.ctx.logger?.warn?.(
          `dsh-zcontext: model info resolution failed (${error instanceof Error ? error.message : String(error)}); nudge/status stay degraded until it succeeds`,
        )
      }
    }
  }

  /** The most recently created live session. @internal */
  private currentSession(): SessionLike | undefined {
    let last: object | undefined
    for (const session of this.liveSessions) last = session
    return last as SessionLike | undefined
  }

  /**
   * The nudge context provider: '' unless a threshold was crossed since the
   * last evaluation (pure function of its inputs; suppressed = no-op on the
   * wire, B2). Below the CCM legal domain the automatic face stays off.
   *
   * Session attribution (W4-4): when the official AssembleContext carries a
   * session (`assembleContextFor` passes the Agent as both `agent` and
   * `scope`, and `Agent.session` is the session — agent-loop/src/agent.ts:127),
   * the evaluation is attributed to THAT session, so multi-session hosts get
   * per-session pressure instead of cross-assembly contamination. The
   * globally-most-recent-session fallback remains for hosts that invoke the
   * provider without a reachable context — a documented limitation there, not
   * a correctness claim.
   */
  private nudgeProvider(assembly?: AssembleContextLike): string {
    try {
      const fromAgent = assembly?.agent?.session
      const fromScope = assembly?.scope?.session
      const attributed =
        fromAgent !== null && typeof fromAgent === 'object'
          ? (fromAgent as SessionLike)
          : fromScope !== null && typeof fromScope === 'object'
            ? (fromScope as SessionLike)
            : undefined
      const session = attributed ?? this.currentSession()
      if (session === undefined) {
        zctxDebug('nudgeProvider: no attributable session — contributing nothing')
        return ''
      }
      const window = this.windowCache.get(session as object)
      // Unknown window: cannot judge pressure honestly → no contribution.
      // Below the CCM domain: the automatic folding face is disabled.
      if (window === undefined || window < CCM_MIN_CONTEXT_WINDOW) {
        zctxDebug(`nudgeProvider: window=${window} (CCM_MIN=${CCM_MIN_CONTEXT_WINDOW}) — contributing nothing`)
        return ''
      }
      const meter = this.runtime.tokenMeter
      if (meter === undefined) {
        zctxDebug('nudgeProvider: tokenMeter unavailable — contributing nothing')
        return ''
      }
      const measurement = meter.measure(session)
      const pressurePct = (measurement.totalTokens / window) * 100
      const prev = this.lastPressure.get(session as object) ?? 0
      this.lastPressure.set(session as object, pressurePct)

      const header = (session as { requestHeader?(): { config?: { maxTokens?: number } } }).requestHeader?.()
      const configuredMax = header?.config?.maxTokens
      const budget = computeBudget({
        contextWindow: window,
        ...(typeof configuredMax === 'number' && configuredMax > 0 ? { maxOutput: configuredMax } : {}),
      })
      const ranges = foldableRanges(
        this.storeFor(session).surfaceNodes(),
        this.validatorConfig(session),
      )
      const contribution = nudgeContextText(prev, pressurePct, parseThresholds(this.config.nudgeThresholds), budget, ranges)
      zctxDebug(`nudgeProvider: window=${window} pressure=${pressurePct.toFixed(1)}% prev=${prev.toFixed(1)}% contribution=${contribution.length} chars`)
      return contribution
    } catch (error: unknown) {
      zctxDebug(`nudgeProvider: evaluation threw — ${error instanceof Error ? error.message : String(error)}`)
      this.ctx.logger?.warn?.(
        `dsh-zcontext: nudge evaluation failed (${error instanceof Error ? error.message : String(error)}); contributing nothing this assembly`,
      )
      return ''
    }
  }
}
