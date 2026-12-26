/**
 * ZCTX-UI B3 acceptance tests (task card D4; DESIGN §2/§3/§4).
 *
 * V1  snapshot API thin wrapper: inject a known ledger → field semantics match
 *     zctx_status, measured|estimated annotation, session 3-arm resolution,
 *     explicit-invisible id does not fall back.
 * V2/V3 four native WebRoutes (page/snapshot/config GET+POST), native req/res
 *     (writeHead/end), async-iterable body, config written via configEditor.edit,
 *     no llm stream in the UI surface.
 * V4 auth three arms (403 / token 200 / same-origin+loopback POST 200) + runtime
 *     token with zero credential literals in source.
 *
 * All credential-looking values in this file are RUNTIME-GENERATED via the
 * token source — no usable literal ever appears (UserPromptSubmit hook rule).
 */

import { describe, expect, it } from 'vitest'

import { FoldStore } from '../src/store.ts'
import { computeBudget } from '../src/budget.ts'
import { foldableRanges } from '../src/fold-engine.ts'
import { configDefaults } from '../src/config.ts'
import type { ZctxToolRuntime } from '../src/tools.ts'
import type { SessionLike, ValidatorConfig } from '../src/types.ts'
import {
  createSnapshotSource,
  registerUiRoutes,
  createTokenSource,
  describeWriteRefusal,
  authorizeRequest,
  authorizeWrite,
  isLoopbackHost,
  unknownFaceHealth,
  type ConfigView,
  type ConfigWriteResult,
} from '../src/ui/index.ts'
import type { WebReqLike, WebResLike } from '../src/ui/auth.ts'
import { MockSession, msg } from './helpers/mock-session.ts'

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/** A routed MockSession carries id + requestHeader like the official Session. */
function routedSession(id: string): MockSession {
  const session = new MockSession()
  const target = session as unknown as {
    id: string
    requestHeader: () => { config: { provider: string; model: string } }
  }
  target.id = id
  target.requestHeader = () => ({ config: { provider: 'deepseek', model: 'test-model' } })
  return session
}

/** Seed a session with a real measured usage sample + foldable surface. */
function seedLedger(session: MockSession): FoldStore {
  session.append('system/message', msg.system('sys'))
  session.append('user/message', msg.user('u1'))
  session.append('assistant/message', msg.assistant('a1', [], {
    inputTokens: 500,
    outputTokens: 50,
    totalTokens: 550,
    cacheReadTokens: 300,
    cacheWriteTokens: 40,
  }))
  const store = new FoldStore()
  store.attach(session)
  return store
}

const validatorConfig: ValidatorConfig = {
  keepRecentMessages: 0,
  keepRecentTokens: 0,
  protectionFloorTokens: 5000,
  minFoldableTokens: 5000,
  maxFoldFraction: 0.6,
  summaryFloorChars: 50,
  summaryCeilingChars: 20000,
  netShrinkTolerance: 1.05,
  contextWindow: 200000,
}

function makeRuntime(storeFor: (s: SessionLike) => FoldStore): ZctxToolRuntime {
  return {
    cleanSampleFloor: configDefaults.cleanSampleFloor,
    preflightMode: 'observe',
    tokenMeter: { measure: () => ({ totalTokens: 550 }) } as ZctxToolRuntime['tokenMeter'],
    storeFor,
    validatorConfig: () => validatorConfig,
  }
}

/** Native-ish response recorder. */
interface RecordedRes extends WebResLike {
  status: number
  headers: Record<string, string>
  body: string
}
function mockRes(): RecordedRes {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status: number, headers?: Record<string, string>) {
      this.status = status
      if (headers) this.headers = headers
      return this
    },
    end(body?: string) {
      this.body = body ?? ''
      return this
    },
  }
}

/** Native request with controllable headers/socket and an async-iterable body. */
function mockReq(init: {
  method?: string
  url?: string
  headers?: Record<string, string>
  remoteAddress?: string
  body?: string
}): WebReqLike & AsyncIterable<unknown> {
  const req = {
    method: init.method ?? 'GET',
    url: init.url ?? '/zctx-ui',
    // ZCTX-HARDEN: a token-less request must carry a loopback Host name
    // (DNS-rebinding guard); a real request always has one, so the default
    // request models one — pass `{ host: '' }` to exercise the absent-Host case.
    headers: { host: '127.0.0.1:18787', ...(init.headers ?? {}) },
    socket: { remoteAddress: init.remoteAddress ?? '127.0.0.1' },
    async *[Symbol.asyncIterator]() {
      if (init.body !== undefined) yield Buffer.from(init.body, 'utf8')
    },
  }
  return req as WebReqLike & AsyncIterable<unknown>
}

function mockWebServer(): {
  webServer: { register(route: { kind: string; path: string; handler: (req: unknown, res: unknown) => void | Promise<void> }): () => void }
  routes: Map<string, (req: unknown, res: unknown) => void | Promise<void>>
  unregistered: string[]
} {
  const routes = new Map<string, (req: unknown, res: unknown) => void | Promise<void>>()
  const unregistered: string[] = []
  const webServer = {
    register(route: { kind: string; path: string; handler: (req: unknown, res: unknown) => void | Promise<void> }) {
      // two registrations share the config path (GET + POST) — key by path+order
      const key = routes.has(route.path) ? `${route.path}#2` : route.path
      routes.set(key, route.handler)
      return () => { unregistered.push(key) }
    },
  }
  return { webServer, routes, unregistered }
}

async function call(
  handler: (req: unknown, res: unknown) => void | Promise<void>,
  req: WebReqLike & AsyncIterable<unknown>,
): Promise<RecordedRes> {
  const res = mockRes()
  await handler(req, res)
  return res
}

// ---------------------------------------------------------------------------
// D1 — snapshot API thin wrapper (V1)
// ---------------------------------------------------------------------------

describe('ZCTX-UI D1: snapshotFor thin wrapper (V1)', () => {
  it('injects a known ledger → fields match zctx_status vocabulary with measured annotation', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const runtime = makeRuntime(() => store)
    const source = createSnapshotSource({
      runtime,
      resolveSession: (id) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
    })
    const snap = source.snapshotFor()

    expect(snap.version).toBe(1)
    expect(snap.sessionResolution).toBe('latest-watched')
    expect(snap.sessionId).toBe('sess-A')
    // measured window + measured token meter
    expect(snap.window.contextWindow).toBe(200000)
    expect(snap.window.totalTokens).toEqual({ value: 550, basis: 'measured' })
    expect(snap.window.pressurePct).toBeCloseTo((550 / 200000) * 100)
    expect(snap.window.routed).toEqual({ provider: 'deepseek', model: 'test-model' })
    // budget/ranges reuse the existing pure cores (same numbers as zctx_status)
    const expectedBudget = computeBudget({ contextWindow: 200000 })
    expect(snap.budget).toEqual(expectedBudget)
    expect(snap.ranges).toEqual(foldableRanges(store.surfaceNodes(), validatorConfig))
    // folds from ledgerEntries
    expect(snap.folds).toEqual(store.ledgerEntries())
    // cache measured authority: real measured sample → basis measured
    expect(snap.cache.basis).toBe('measured')
    expect(snap.cache.measured).toBe(true)
    expect(snap.cache.samples).toBeGreaterThanOrEqual(1)
    // attribution from observabilitySnapshot; netTokensSaved basis follows threeState dominance
    expect(snap.attribution).toBeDefined()
    expect(snap.attribution?.foldCount).toBe(store.ledgerEntries().length)
    expect(snap.attribution?.threeState).toEqual(store.observabilitySnapshot().threeState)
    expect(['measured', 'estimated', 'none']).toContain(snap.attribution?.netTokensSaved.basis)
    expect(snap.degraded).toEqual([])
  })

  it('explicit watched id resolves via resolveSession → sessionResolution=explicit', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: (id) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
    })
    const snap = source.snapshotFor('sess-A')
    expect(snap.sessionResolution).toBe('explicit')
    expect(snap.sessionId).toBe('sess-A')
  })

  it('explicit INVISIBLE id returns empty snapshot + degraded, NEVER falls back to latest', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: (id) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
    })
    const snap = source.snapshotFor('ghost-id')
    expect(snap.sessionResolution).toBe('none')
    expect(snap.sessionId).toBeUndefined()
    expect(snap.degraded).toContain('session ghost-id not watched')
    expect(snap.folds).toEqual([])
    expect(snap.ranges).toEqual([])
    expect(snap.attribution).toBeUndefined()
    // face health is session-independent — still present
    expect(snap.faceHealth).toBeDefined()
  })

  it('no session → empty snapshot + degraded, face health still shown', () => {
    const store = new FoldStore()
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: () => undefined,
      currentSession: () => undefined,
      windowFor: () => undefined,
      faceHealth: () => unknownFaceHealth(),
    })
    const snap = source.snapshotFor()
    expect(snap.sessionResolution).toBe('none')
    expect(snap.degraded).toContain('no active session')
    expect(snap.faceHealth.state).toBe('absent')
  })

  it('token meter failure → totalTokens basis unknown (honest, no fake value)', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const runtime = makeRuntime(() => store)
    const broken = { ...runtime, tokenMeter: { measure: () => { throw new Error('meter down') } } as ZctxToolRuntime['tokenMeter'] }
    const source = createSnapshotSource({
      runtime: broken,
      resolveSession: () => session,
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
    })
    const snap = source.snapshotFor('sess-A')
    expect(snap.window.totalTokens?.basis).toBe('unknown')
    expect(snap.degraded.some((d) => d.includes('token meter failed'))).toBe(true)
  })

  it('no usage samples → cache basis none (not estimated fabrication)', () => {
    const session = routedSession('sess-empty') as unknown as SessionLike
    const store = new FoldStore()
    store.attach(session as MockSession)
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: () => session,
      currentSession: () => session,
      windowFor: () => undefined,
      faceHealth: () => unknownFaceHealth(),
    })
    const snap = source.snapshotFor('sess-empty')
    expect(snap.cache.basis).toBe('none')
    expect(snap.cache.samples).toBe(0)
  })

  it('B5-5: exposes availableSessions (thin list of watched ids)', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: (id) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      listSessions: () => ['sess-A', 'sess-B'],
      faceHealth: () => unknownFaceHealth(),
    })
    expect(source.snapshotFor().availableSessions).toEqual(['sess-A', 'sess-B'])
    expect(source.snapshotFor('ghost').availableSessions).toEqual(['sess-A', 'sess-B'])
  })

  it('B5-3: storeFor throwing → degraded empty snapshot, never throws', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const runtime = makeRuntime(() => { throw new Error('store boom') })
    const source = createSnapshotSource({
      runtime,
      resolveSession: () => session,
      currentSession: () => session,
      windowFor: () => undefined,
      faceHealth: () => unknownFaceHealth(),
    })
    let snap: ReturnType<typeof source.snapshotFor> | undefined
    expect(() => { snap = source.snapshotFor('sess-A') }).not.toThrow()
    expect(snap?.sessionResolution).toBe('degraded')
    expect(snap?.degraded.some((d) => d.includes('store resolution failed'))).toBe(true)
    expect(snap?.folds).toEqual([])
  })

  it('B5-3: route target read throwing → degraded empty snapshot, never throws', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    // routedRequestTarget already try/catches session.requestHeader() itself;
    // to exercise snapshot.ts's OUTER guard we make header.config throw (this
    // read sits AFTER routedRequestTarget's internal try/catch).
    ;(session as unknown as { requestHeader: () => unknown }).requestHeader = () => {
      return new Proxy({}, { get() { throw new Error('header.config boom') } })
    }
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: () => session,
      currentSession: () => session,
      windowFor: () => undefined,
      faceHealth: () => unknownFaceHealth(),
    })
    let snap: ReturnType<typeof source.snapshotFor> | undefined
    expect(() => { snap = source.snapshotFor('sess-A') }).not.toThrow()
    expect(snap?.sessionResolution).toBe('degraded')
    expect(snap?.degraded.some((d) => d.includes('route target read failed'))).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// D2 — auth three arms (V4)
// ---------------------------------------------------------------------------

describe('ZCTX-UI D2: bridge token authorization (V4)', () => {
  const token = `zctx_${Date.now().toString(36)}_${createTokenSource().token()}`

  it('token generated at runtime is non-empty and non-deterministic', () => {
    const a = createTokenSource().token()
    const b = createTokenSource().token()
    expect(a).toBeTruthy()
    expect(b).toBeTruthy()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[0-9a-f]{32}$/)
  })

  it('authorizeRequest: valid token header passes; wrong token fails', () => {
    const withToken = mockReq({ headers: { 'x-zctx-token': token } })
    expect(authorizeRequest(withToken, token)).toBe(true)
    const wrong = mockReq({ headers: { 'x-zctx-token': createTokenSource().token() } })
    expect(authorizeRequest(wrong, token)).toBe(false)
  })

  it('authorizeRequest: loopback (no origin, no token) passes', () => {
    const local = mockReq({ headers: {}, remoteAddress: '127.0.0.1' })
    expect(authorizeRequest(local, token)).toBe(true)
    const remote = mockReq({ headers: {}, remoteAddress: '8.8.8.8' })
    expect(authorizeRequest(remote, token)).toBe(false)
  })

  it('authorizeRequest: same-origin (origin host == host) passes; cross-origin fails', () => {
    const same = mockReq({ headers: { origin: 'http://localhost:5173', host: 'localhost:5173' }, remoteAddress: '8.8.8.8' })
    expect(authorizeRequest(same, token)).toBe(true)
    const cross = mockReq({ headers: { origin: 'http://evil.example', host: 'localhost:5173' }, remoteAddress: '8.8.8.8' })
    expect(authorizeRequest(cross, token)).toBe(false)
  })

  it('authorizeWrite: token, or (loopback AND same-origin); a remote same-origin socket alone fails', () => {
    expect(authorizeWrite(mockReq({ headers: { 'x-zctx-token': token } }), token)).toBe(true)
    expect(authorizeWrite(mockReq({
      headers: { origin: 'http://localhost:5173', host: 'localhost:5173' },
      remoteAddress: '127.0.0.1',
    }), token)).toBe(true)
    expect(authorizeWrite(mockReq({
      headers: { origin: 'http://localhost:5173', host: 'localhost:5173' },
      remoteAddress: '8.8.8.8',
    }), token)).toBe(false)
  })

  it('authorizeWrite: a PRESENT foreign origin is refused even from loopback (web-page writes, opaque `null`)', () => {
    expect(authorizeWrite(mockReq({
      headers: { origin: 'http://evil.example', host: 'localhost:5173' },
      remoteAddress: '127.0.0.1',
    }), token)).toBe(false)
    expect(authorizeWrite(mockReq({ headers: { origin: 'null', host: 'localhost:5173' }, remoteAddress: '127.0.0.1' }), token)).toBe(false)
    expect(authorizeWrite(mockReq({ headers: { origin: 'dsh-app://app', host: '127.0.0.1:59805' }, remoteAddress: '127.0.0.1' }), token)).toBe(false)
  })

  it('authorizeWrite: NO origin header + loopback writes (0.3.0 desktop shell strips origin before the Host); never from a remote socket, never without a loopback Host', () => {
    // ZCTX-030RC5: the official shell's forwardWebRequest validates the webview
    // origin itself, deletes `origin`/`host`, then forwards — a panel save
    // reached the plugin with no origin header and the old rule answered 403.
    // The shell's Node fetch then sets Host from the target URL (127.0.0.1:<port>),
    // and ZCTX-HARDEN requires that loopback Host name.
    // Browsers always attach Origin to a cross-origin POST, so an absent one
    // is a local client, not a web page.
    expect(authorizeWrite(mockReq({ headers: {}, remoteAddress: '127.0.0.1' }), token)).toBe(true)
    expect(authorizeWrite(mockReq({ headers: { host: '127.0.0.1:59805' }, remoteAddress: '::1' }), token)).toBe(true)
    expect(authorizeWrite(mockReq({ headers: { host: '[::1]:59805' }, remoteAddress: '::1' }), token)).toBe(true)
    expect(authorizeWrite(mockReq({ headers: { host: '' }, remoteAddress: '127.0.0.1' }), token)).toBe(false)
    expect(authorizeWrite(mockReq({ headers: {}, remoteAddress: '8.8.8.8' }), token)).toBe(false)
    expect(authorizeWrite({ headers: {} }, token)).toBe(false) // no socket → fail closed (mockReq defaults to loopback)
  })

  it('authorizeWrite: a DNS-rebinding origin (Origin == Host == a non-loopback name) is refused — the loopback-Host guard (ZCTX-HARDEN)', () => {
    // A page on evil.example resolving to 127.0.0.1 sends Origin evil.example
    // AND Host evil.example: same-origin would pass on a host without the
    // desktop shell's upstream check. The loopback Host name requirement refuses it.
    const rebound = mockReq({
      headers: { origin: 'http://evil.example:18787', host: 'evil.example:18787' },
      remoteAddress: '127.0.0.1',
    })
    expect(authorizeWrite(rebound, token)).toBe(false)
    expect(authorizeRequest(rebound, token)).toBe(false)
    // A loopback-sounding hostname that is NOT loopback is refused too.
    expect(isLoopbackHost(mockReq({ headers: { host: '127.0.0.1.evil.example:18787' } }))).toBe(false)
    expect(isLoopbackHost(mockReq({ headers: { host: 'localhost.evil.example' } }))).toBe(false)
    // Plain loopback names pass, with or without a port; IPv6 brackets are parsed.
    for (const host of ['127.0.0.1:18787', '127.0.0.1', 'localhost:18787', 'LOCALHOST', '[::1]:18787']) {
      expect(isLoopbackHost(mockReq({ headers: { host } })), host).toBe(true)
    }
    expect(isLoopbackHost(mockReq({ headers: { host: '' } }))).toBe(false)
    expect(isLoopbackHost({ headers: {} })).toBe(false)
    // Same-origin page on a loopback name still passes both arms.
    expect(authorizeWrite(mockReq({ headers: { origin: 'http://localhost:18787', host: 'localhost:18787' } }), token)).toBe(true)
    expect(authorizeRequest(mockReq({ headers: { origin: 'http://127.0.0.1:18787', host: '127.0.0.1:18787' } }), token)).toBe(true)
  })

  it('authorizeWrite: a present wrong token fails closed — no fall-through to the loopback arm', () => {
    expect(authorizeWrite(mockReq({ headers: { 'x-zctx-token': 'nope' }, remoteAddress: '127.0.0.1' }), token)).toBe(false)
    expect(authorizeWrite(mockReq({
      headers: { 'x-zctx-token': 'nope', origin: 'http://localhost:5173', host: 'localhost:5173' },
      remoteAddress: '127.0.0.1',
    }), token)).toBe(false)
  })

  it('describeWriteRefusal: names the failed arm with booleans only — never a header value', () => {
    const detail = describeWriteRefusal(mockReq({
      headers: { origin: 'http://evil.example', host: 'localhost:5173', 'x-zctx-token': 'secret-shaped-value' },
      remoteAddress: '8.8.8.8',
    }))
    expect(detail).toBe('token=present origin=present loopback=false loopback-host=true same-origin=false')
    const reboundDetail = describeWriteRefusal(mockReq({
      headers: { origin: 'http://evil.example:18787', host: 'evil.example:18787' },
      remoteAddress: '127.0.0.1',
    }))
    expect(reboundDetail).toBe('token=absent origin=present loopback=true loopback-host=false same-origin=true')
    expect(detail).not.toContain('secret-shaped-value')
    expect(detail).not.toContain('evil.example')
    expect(reboundDetail).not.toContain('evil.example')
  })
})

// ---------------------------------------------------------------------------
// D2 — four native WebRoutes (V2/V3)
// ---------------------------------------------------------------------------

describe('ZCTX-UI D2: native WebRoutes (V2/V3)', () => {
  const session = routedSession('sess-A') as unknown as SessionLike
  const store = seedLedger(session as MockSession)
  const snapshotSource = createSnapshotSource({
    runtime: makeRuntime(() => store),
    resolveSession: (id) => (id === 'sess-A' ? session : undefined),
    currentSession: () => session,
    windowFor: () => 200000,
    faceHealth: () => unknownFaceHealth(),
  })
  const configView: ConfigView = { fields: { enabled: true }, faceSwitches: { preflightMode: 'observe' }, writable: true }
  let editCalls: { entry: unknown; patch: Record<string, unknown> }[] = []
  const editor = {
    entries: () => [{ options: { id: 'dsh-zcontext' } }],
    edit: (entry: unknown, change: (c: Record<string, unknown>, i: Record<string, unknown>) => Record<string, unknown>) => {
      const patch = change({ enabled: false }, {})
      editCalls.push({ entry, patch })
    },
  }
  const ctx = { get: (k: string) => (k === 'configEditor' ? editor : undefined), logger: { info: () => undefined } }

  function setup(desktopLocale?: () => string | undefined) {
    editCalls = []
    const { webServer, routes, unregistered } = mockWebServer()
    const disposer = registerUiRoutes({
      ledgerStats: () => ({ totalFolds: 0, totalTokensSaved: 0, sessionsCount: 0, lastFoldAt: undefined, schemaVersion: 1 }),
      ctx,
      webServer,
      snapshotFor: (id) => snapshotSource.snapshotFor(id),
      getConfig: () => configView,
      // ZCTX-I18NFIX: the desktop shell locale probe (undefined in tests unless
      // the case injects one — the route then reports locale:null).
      ...(desktopLocale === undefined ? {} : { desktopLocale }),
      writeConfig: (patch) => {
        const result = editor.edit(editor.entries()[0], () => ({ ...patch }))
        return result === undefined ? { ok: true } as ConfigWriteResult : result
      },
    })
    return { routes, unregistered, disposer }
  }

  it('registers all three native routes (page removed — dsh-app:// webview origin)', () => {
    const { routes } = setup()
    expect([...routes.keys()].sort()).toEqual(
      ['/zctx-ui/api/config', '/zctx-ui/api/snapshot', '/zctx-ui/api/stats'].sort(),
    )
  })

  it('GET /zctx-ui/api/snapshot returns 200 JSON snapshot; ?session= resolves explicit', async () => {
    const { routes } = setup(() => undefined)
    const res = await call(
      routes.get('/zctx-ui/api/snapshot')!,
      mockReq({ method: 'GET', url: '/zctx-ui/api/snapshot?session=sess-A', headers: { origin: 'http://localhost', host: 'localhost' } }),
    )
    expect(res.status).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.version).toBe(1)
    expect(body.sessionResolution).toBe('explicit')
    expect(body.sessionId).toBe('sess-A')
    // ZCTX-I18NFIX: an absent desktop locale reports null (the client then
    // falls back to navigator → default zh) — the field is always present.
    expect(body.locale).toBe(null)
  })

  it('ZCTX-I18NFIX: the snapshot carries the desktop shell locale (real-device zh-CN)', async () => {
    const { routes } = setup(() => 'zh-CN')
    const res = await call(
      routes.get('/zctx-ui/api/snapshot')!,
      mockReq({ method: 'GET', url: '/zctx-ui/api/snapshot', headers: { origin: 'http://localhost', host: 'localhost' } }),
    )
    expect(res.status).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.locale).toBe('zh-CN')
    // The rest of the snapshot is untouched (spread, not replace).
    expect(body.version).toBe(1)
    expect(body.sessionResolution).toBe('latest-watched')
  })

  // -- ZCTX-AUTOUI: the run-mode face rides the snapshot body ---------------

  it('ZCTX-AUTOUI: the snapshot carries the patcher marker (present + patchSet) when the accessor answers', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: (id) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
      patchFace: () => ({ state: 'present', patchSet: 'patcher-auto-20261118a', version: '0.2.2-rc.5' }),
    })
    const snap = source.snapshotFor('sess-A')
    expect(snap.patchFace).toEqual({ state: 'present', patchSet: 'patcher-auto-20261118a', version: '0.2.2-rc.5' })
  })

  it('ZCTX-AUTOUI: absent patch set reports absent; no accessor omits the face entirely (older wiring)', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const base = {
      runtime: makeRuntime(() => store),
      resolveSession: (id: string) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
    }
    expect(createSnapshotSource({ ...base, patchFace: () => ({ state: 'absent' }) }).snapshotFor('sess-A').patchFace)
      .toEqual({ state: 'absent' })
    // Older wiring: no accessor → the field is absent (panel omits the row).
    expect(createSnapshotSource(base).snapshotFor('sess-A').patchFace).toBeUndefined()
  })

  it('ZCTX-AUTOUI: a throwing patch accessor degrades to unknown (never breaks the snapshot)', () => {
    const session = routedSession('sess-A') as unknown as SessionLike
    const store = seedLedger(session as MockSession)
    const source = createSnapshotSource({
      runtime: makeRuntime(() => store),
      resolveSession: (id) => (id === 'sess-A' ? session : undefined),
      currentSession: () => session,
      windowFor: () => 200000,
      faceHealth: () => unknownFaceHealth(),
      patchFace: () => {
        throw new Error('marker exploded')
      },
    })
    expect(source.snapshotFor('sess-A').patchFace).toEqual({ state: 'unknown' })
  })

  it('GET /zctx-ui/api/stats returns 200 JSON durable-ledger aggregates (V2)', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/stats')!,
      mockReq({ method: 'GET', headers: { origin: 'http://localhost', host: 'localhost' } }),
    )
    expect(res.status).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.ok).toBe(true)
    expect(body.stats.schemaVersion).toBe(1)
    expect(typeof body.stats.totalFolds).toBe('number')
  })

  it('GET /zctx-ui/api/config returns 200 JSON config view', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({ method: 'GET', headers: { origin: 'http://localhost', host: 'localhost' } }),
    )
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual(configView)
  })

  it('POST /zctx-ui/api/config reads async-iterable body and writes via configEditor.edit', async () => {
    const { routes } = setup()
    const patch = { enabled: false, maxFoldFraction: 0.5 }
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({
        method: 'POST',
        headers: { origin: 'http://localhost', host: 'localhost' },
        remoteAddress: '127.0.0.1',
        body: JSON.stringify(patch),
      }),
    )
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ ok: true })
    expect(editCalls).toHaveLength(1)
    expect(editCalls[0].patch).toEqual(patch)
    expect(editCalls[0].entry).toMatchObject({ options: { id: 'dsh-zcontext' } })
  })

  it('POST /zctx-ui/api/config from the 0.3.0 desktop shell — NO origin, NO token, loopback socket + loopback Host — saves (200, edit once)', async () => {
    // ZCTX-030RC5: the desktop shell validates the webview Origin itself and
    // strips origin/host before forwarding to the Host; on the real device this
    // exact shape answered 403 until the write rule took the absent-origin arm.
    // ZCTX-HARDEN: the shell's Node fetch sets Host from the target URL, so the
    // forwarded request carries `Host: 127.0.0.1:<port>` (mockReq's default) and
    // that loopback Host name is now required for every token-less arm.
    const { routes } = setup()
    const patch = { maxFoldFraction: 0.5 }
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({ method: 'POST', headers: {}, remoteAddress: '::1', body: JSON.stringify(patch) }),
    )
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ ok: true })
    expect(editCalls).toHaveLength(1)
    expect(editCalls[0].patch).toEqual(patch)
  })

  it('POST /zctx-ui/api/config with a non-loopback Host (DNS-rebinding shape) → 403, never calls edit (ZCTX-HARDEN)', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({
        method: 'POST',
        headers: { origin: 'http://evil.example:18787', host: 'evil.example:18787' },
        remoteAddress: '127.0.0.1',
        body: JSON.stringify({ maxFoldFraction: 0.5 }),
      }),
    )
    expect(res.status).toBe(403)
    expect(editCalls).toHaveLength(0)
    expect(JSON.parse(res.body).detail).toContain('loopback-host=false')
  })

  it('POST rejects unknown keys (400) and never calls edit', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({
        method: 'POST',
        headers: { origin: 'http://localhost', host: 'localhost' },
        remoteAddress: '127.0.0.1',
        body: JSON.stringify({ providers: [] }),
      }),
    )
    expect(res.status).toBe(400)
    expect(editCalls).toHaveLength(0)
  })

  it('ZCTX-I18NFIX: uiLanguage writes as auto|zh|en and rejects any other value (400)', async () => {
    const { routes } = setup()
    for (const value of ['auto', 'zh', 'en']) {
      const res = await call(
        routes.get('/zctx-ui/api/config')!,
        mockReq({
          method: 'POST',
          headers: { origin: 'http://localhost', host: 'localhost' },
          remoteAddress: '127.0.0.1',
          body: JSON.stringify({ uiLanguage: value }),
        }),
      )
      expect(res.status).toBe(200)
      expect(editCalls[editCalls.length - 1].patch).toEqual({ uiLanguage: value })
    }
    for (const value of ['ZH', 'english', 'jp', '', 1, null]) {
      const res = await call(
        routes.get('/zctx-ui/api/config')!,
        mockReq({
          method: 'POST',
          headers: { origin: 'http://localhost', host: 'localhost' },
          remoteAddress: '127.0.0.1',
          body: JSON.stringify({ uiLanguage: value }),
        }),
      )
      expect(res.status).toBe(400)
    }
    // The bad values never reached the editor.
    expect(editCalls).toHaveLength(3)
  })

  it('ZCTX-AUTOUI: preflightMode writes as off|observe|enforce|auto and rejects any other value (400)', async () => {
    const { routes } = setup()
    for (const value of ['off', 'observe', 'enforce', 'auto']) {
      const res = await call(
        routes.get('/zctx-ui/api/config')!,
        mockReq({
          method: 'POST',
          headers: { origin: 'http://localhost', host: 'localhost' },
          remoteAddress: '127.0.0.1',
          body: JSON.stringify({ preflightMode: value }),
        }),
      )
      expect(res.status).toBe(200)
      expect(editCalls[editCalls.length - 1].patch).toEqual({ preflightMode: value })
    }
    for (const value of ['ENFORCE', 'automatic', '', 3, null]) {
      const res = await call(
        routes.get('/zctx-ui/api/config')!,
        mockReq({
          method: 'POST',
          headers: { origin: 'http://localhost', host: 'localhost' },
          remoteAddress: '127.0.0.1',
          body: JSON.stringify({ preflightMode: value }),
        }),
      )
      expect(res.status).toBe(400)
    }
    expect(editCalls).toHaveLength(4)
  })

  it('no token + remote non-loopback → 403 on snapshot GET', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/snapshot')!,
      mockReq({ method: 'GET', remoteAddress: '8.8.8.8' }),
    )
    expect(res.status).toBe(403)
    expect(JSON.parse(res.body)).toEqual({ ok: false, error: 'unauthorized' })
  })

  it('no token + a foreign origin → 403 on config POST, carrying the boolean-only refusal detail', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({ method: 'POST', remoteAddress: '8.8.8.8', headers: { origin: 'http://evil.example', host: 'localhost:5173' } }),
    )
    expect(res.status).toBe(403)
    expect(JSON.parse(res.body)).toEqual({ ok: false, error: 'unauthorized', detail: 'token=absent origin=present loopback=false loopback-host=true same-origin=false' })
  })

  it('POST remote non-loopback without token → 403 (write tightened)', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/config')!,
      mockReq({ method: 'POST', headers: { host: 'example.com' }, remoteAddress: '8.8.8.8', body: '{}' }),
    )
    expect(res.status).toBe(403)
    expect(editCalls).toHaveLength(0)
  })

  it('method mismatch → 405', async () => {
    const { routes } = setup()
    const res = await call(
      routes.get('/zctx-ui/api/snapshot')!,
      mockReq({ method: 'POST', headers: { origin: 'http://localhost', host: 'localhost' } }),
    )
    expect(res.status).toBe(405)
  })

  it('registers the disposer via ctx.effect exactly ONCE (B5-2 dedup)', () => {
    const effectLabels: string[] = []
    const { webServer } = mockWebServer()
    const effectCtx = {
      ...ctx,
      effect: (_fn: unknown, label?: string) => { effectLabels.push(label ?? ''); return undefined },
    }
    registerUiRoutes({
      ledgerStats: () => ({ totalFolds: 0, totalTokensSaved: 0, sessionsCount: 0, lastFoldAt: undefined, schemaVersion: 1 }),
      ctx: effectCtx,
      webServer,
      snapshotFor: (id) => snapshotSource.snapshotFor(id),
      getConfig: () => configView,
      writeConfig: () => ({ ok: true }),
    })
    const uiRouteEffects = effectLabels.filter((label) => label === 'zctx-ui-routes')
    expect(uiRouteEffects).toHaveLength(1)
  })

  it('disposer unregisters all routes', () => {
    const { routes, unregistered, disposer } = setup()
    // 3 paths (page / snapshot / config) — config handles GET+POST internally.
    expect(routes.size).toBe(3)
    disposer()
    expect(unregistered).toHaveLength(3)
  })

  it('no webServer (CLI headless) → no-op disposer, no throw', () => {
    const disposer = registerUiRoutes({
      ledgerStats: () => ({ totalFolds: 0, totalTokensSaved: 0, sessionsCount: 0, lastFoldAt: undefined, schemaVersion: 1 }),
      ctx: { get: () => undefined },
      snapshotFor: (id) => snapshotSource.snapshotFor(id),
      getConfig: () => configView,
      writeConfig: () => ({ ok: false, error: 'unavailable' }),
    })
    expect(() => disposer()).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// V4 credential-literal guard — source has no usable token literal
// ---------------------------------------------------------------------------

describe('ZCTX-UI V4: zero credential literals in source', () => {
  it('auth.ts generates tokens only via node:crypto randomBytes (no literal)', async () => {
    const { readFile } = await import('node:fs/promises')
    const { fileURLToPath } = await import('node:url')
    const src = await readFile(fileURLToPath(new URL('../src/ui/auth.ts', import.meta.url)), 'utf8')
    expect(src).toContain('randomBytes')
    // No hard-coded credential literal of the token shape (prefix + hex blob).
    expect(src).not.toMatch(/['"`]zctx_[0-9a-z]+_[0-9a-f]{16,}['"`]/)
  })
})

// ---------------------------------------------------------------------------
// B5 rework r1: multi-session switcher (B5-5) + attribute escaping (B5-6)
// ---------------------------------------------------------------------------


