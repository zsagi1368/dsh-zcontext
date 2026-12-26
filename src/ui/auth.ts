/**
 * Bridge authorization for the zctx UI routes (ZCTX-UI DESIGN §3.3) — D2.
 *
 * ZERO-CREDENTIAL LITERAL RULE: the bridge token is generated at runtime via
 * `node:crypto` randomBytes. No usable credential literal appears in source,
 * examples, or tests (UserPromptSubmit hook hard constraint). The token lives
 * only in the `registerUiRoutes` closure — never logged, never written to
 * disk, never embedded in a snapshot.
 *
 * Authorization arms (DESIGN §3.3, aligned with AutoPilot authorizeAction):
 *   1. `x-zctx-token` header non-empty → constant identity compare with token.
 *   2. no token header + `origin` present → same-origin (URL(origin).host == host).
 *   3. no origin → loopback socket address.
 *   4. otherwise → false.
 * Write routes further require token OR (loopback AND (same-origin OR no origin
 * header) — see `authorizeWrite` for the 0.3.0 desktop channel).
 * Every token-less arm also requires the Host header to be a loopback name
 * (`isLoopbackHost`) — the DNS-rebinding guard (ZCTX-HARDEN).
 *
 * Native Node req/res only (no Express helpers): lowercase `req.headers`,
 * first value wins on repeated headers.
 *
 * @module ui/auth
 */

import { randomBytes } from 'node:crypto'
import { timingSafeEqual } from 'node:crypto'

/** Minimal native Node request shape the handlers rely on. */
export interface WebReqLike {
  readonly method?: string
  readonly url?: string
  readonly headers: Record<string, string | string[] | undefined>
  readonly socket?: { readonly remoteAddress?: string }
}

/** Minimal native Node response shape the handlers rely on. */
export interface WebResLike {
  writeHead(status: number, headers?: Record<string, string>): unknown
  end(body?: string): unknown
}

/** Runtime token source — no literal, ever. */
export function createTokenSource(): { token(): string } {
  return { token: () => randomBytes(16).toString('hex') }
}

/** First value of a lowercase header (node http shape: repeats take the first). */
export function firstHeader(req: WebReqLike, name: string): string | undefined {
  const value = req.headers[name]
  if (Array.isArray(value)) return value[0]
  return value
}

/** Loopback socket check (DESIGN §3.3 arm 3). */
export function isLoopback(req: WebReqLike): boolean {
  const address = req.socket?.remoteAddress
  if (address === undefined) return false
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

/** Same-origin check: URL(origin).host == the request Host header. */
export function isSameOrigin(req: WebReqLike): boolean {
  const origin = firstHeader(req, 'origin')
  const host = firstHeader(req, 'host')
  if (origin === undefined || origin.length === 0 || host === undefined || host.length === 0) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/**
 * The Host header's hostname is a loopback name (`127.0.0.1`, `localhost`,
 * `::1`). The DNS-rebinding guard (ZCTX-HARDEN): a page on a name that
 * resolves to 127.0.0.1 still sends its OWN name as `Host`, and the
 * same-origin arm compares `Origin` with `Host` — so without this check a
 * rebinding page satisfies the same-origin arm on any host that lacks the
 * desktop shell's upstream Origin check. Token-less arms require it.
 */
export function isLoopbackHost(req: WebReqLike): boolean {
  const host = firstHeader(req, 'host')
  if (host === undefined || host.length === 0) return false
  let hostname = host
  if (host.startsWith('[')) {
    const end = host.indexOf(']')
    if (end < 0) return false
    hostname = host.slice(1, end)
  } else {
    const colon = host.lastIndexOf(':')
    hostname = colon < 0 ? host : host.slice(0, colon)
  }
  const name = hostname.toLowerCase()
  return name === '127.0.0.1' || name === 'localhost' || name === '::1'
}

/** Constant-time-ish token compare; length mismatch → false. */
function tokenMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  try {
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

/** Does the request carry a matching token header? */
export function hasValidToken(req: WebReqLike, expectedToken: string): boolean {
  const header = firstHeader(req, 'x-zctx-token') ?? ''
  return header.length > 0 && tokenMatches(header, expectedToken)
}

/** Read authorization (DESIGN §3.3 arms 1-4). A PRESENT token header is
 * authoritative: a wrong token fails closed (no fall-through to loopback) —
 * aligned with AutoPilot authorizeAction's direct `return header === token`. */
export function authorizeRequest(req: WebReqLike, expectedToken: string): boolean {
  const header = firstHeader(req, 'x-zctx-token') ?? ''
  if (header.length > 0) return tokenMatches(header, expectedToken)
  // No token header: the Host must be a loopback name (DNS-rebinding guard),
  // then origin present → same-origin; absent → loopback socket.
  if (!isLoopbackHost(req)) return false
  const origin = firstHeader(req, 'origin')
  if (origin !== undefined && origin.length > 0) return isSameOrigin(req)
  return isLoopback(req)
}

/** Whether the request carries a non-empty `origin` header. */
export function hasOrigin(req: WebReqLike): boolean {
  const origin = firstHeader(req, 'origin')
  return origin !== undefined && origin.length > 0
}

/**
 * Write authorization — stricter than reads: token OR (loopback AND no foreign
 * origin). Present-but-wrong token fails closed (same rule as read authorization).
 *
 * A PRESENT origin must be same-origin: browsers attach `Origin` to every
 * cross-origin POST (fetch, XHR, forms; an opaque origin arrives as the literal
 * `null`), so a write carrying any other origin is some web page and is refused.
 * An ABSENT origin rests on the loopback socket alone (ZCTX-030RC5): the 0.3.0
 * desktop shell validates the webview's `Origin: dsh-app://app` itself and then
 * STRIPS `origin` and `host` before forwarding the request to the Host
 * (`forwardWebRequest`, shell lib/main.js), so a panel save arrives with no
 * origin header and the pre-0.3.0 same-origin rule rejected every save with
 * 403. No browser can produce that shape on a cross-origin POST; a client that
 * can is a local process already inside the machine's trust boundary.
 *
 * Both token-less arms also require the Host to be a loopback name
 * (`isLoopbackHost`, ZCTX-HARDEN): a DNS-rebinding page sends its own name as
 * Host, so the same-origin comparison passes but the loopback-name check
 * refuses it. The shell-forwarded request carries `Host: 127.0.0.1:<port>`
 * (Node fetch sets Host from the target URL after the shell deletes the
 * incoming one).
 */
export function authorizeWrite(req: WebReqLike, expectedToken: string): boolean {
  const header = firstHeader(req, 'x-zctx-token') ?? ''
  if (header.length > 0) return tokenMatches(header, expectedToken)
  if (!isLoopback(req) || !isLoopbackHost(req)) return false
  return !hasOrigin(req) || isSameOrigin(req)
}

/** Why a token-less write was refused — booleans only, never a header value:
 * the 403 body carries it so a rule drift is readable straight from the probe. */
export function describeWriteRefusal(req: WebReqLike): string {
  const tokenPresent = (firstHeader(req, 'x-zctx-token') ?? '').length > 0
  return `token=${tokenPresent ? 'present' : 'absent'} origin=${hasOrigin(req) ? 'present' : 'absent'} loopback=${isLoopback(req)} loopback-host=${isLoopbackHost(req)} same-origin=${isSameOrigin(req)}`
}

/** Native JSON response (aligned with AutoPilot sendJson). */
export function sendJson(res: WebResLike, status: number, payload: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(payload))
}
