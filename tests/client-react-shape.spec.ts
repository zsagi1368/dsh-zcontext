/**
 * ZCTX-030RC5 — the client bundle must never take a non-React value for React.
 * Root cause on the real 0.3.0 device (captured from the webview): the loader
 * calls `apply(ctx, { providers })` and the argument carries a provider HANDLE
 * named `React` (`{ get, getSnapshot, subscribe }`); the old `resolveReact`
 * returned any non-undefined `adapters.React`, so the handle reached the slot
 * factories — "slot entry crashed in 'sidebar.panellist'" dropped the
 * left-menu entry and "slot entry crashed in 'main': TypeError: e is not a
 * function" left the panel blank. The shared module table's `require('react')`
 * is a proper namespace on both hosts; every path here is crash-free.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { clientSourceDigest } from '../tsdown.config'
import {
  applyWith,
  createPanelComponent,
  createPanelIcon,
  createSummaryCard,
  describeModuleShape,
  reactNamespace,
  type ClientCtx,
} from '../src/client/index.ts'

const reactDouble = () => ({
  createElement: (type: unknown, props?: unknown, ...children: unknown[]) => ({ type, props, children }),
})

describe('reactNamespace (ZCTX-030RC5)', () => {
  it('accepts the namespace itself and an ESM namespace whose React is under default', () => {
    const react = reactDouble()
    expect(reactNamespace(react)).toBe(react)
    expect(reactNamespace({ default: react })).toBe(react)
  })

  it('treats anything without a callable createElement as no React', () => {
    for (const mod of [{}, { default: {} }, { createElement: 'nope' }, undefined, null, 'react', 19]) {
      expect(reactNamespace(mod)).toBeUndefined()
    }
  })
})

describe('slot factories never crash on an unusable React (ZCTX-030RC5)', () => {
  it('createPanelIcon: unusable React → a null icon; default-wrapped React → a real element', () => {
    const Null = createPanelIcon({} as never)
    expect(Null()).toBeNull()
    expect(Null()).toBeNull()
    const Icon = createPanelIcon({ default: reactDouble() } as never)
    const element = Icon() as { type: unknown; props: { className?: string }; children: unknown[] }
    expect(element.type).toBe('span')
    expect(element.props.className).toBe('zctx-panel-icon')
    expect(element.children).toEqual(['◎'])
  })

  it('createSummaryCard: unusable React → undefined (caller degrades); default-wrapped React → a component', () => {
    expect(createSummaryCard({} as never, undefined, async () => '')).toBeUndefined()
    expect(createSummaryCard({ createElement: 1 } as never, undefined, async () => '')).toBeUndefined()
    const Card = createSummaryCard({ default: reactDouble() } as never, { foldCount: 0, pressurePct: 1, sessionId: 's' }, async () => '')
    expect(typeof Card).toBe('function')
    expect(Card).toBeDefined()
  })

  it('createPanelComponent: a usable namespace builds the panel root; a non-namespace (the 0.3.0 React HANDLE) builds nothing', () => {
    const reactHandle = () => ({ get: () => reactDouble(), getSnapshot: () => reactDouble(), subscribe: () => () => undefined })
    expect(createPanelComponent(reactHandle(), async () => '{}')).toBeUndefined()
    expect(createPanelComponent({ default: { createElement: 1 } }, async () => '{}')).toBeUndefined()
    const cleanups: Array<() => void> = []
    const react = {
      ...reactDouble(),
      useState: <T>(initial: T): [T, (next: T) => void] => [initial, () => undefined],
      useEffect: (effect: () => unknown) => {
        const done = effect()
        if (typeof done === 'function') cleanups.push(done as () => void)
      },
    }
    const Panel = createPanelComponent({ default: react }, async () => '{}')
    expect(Panel).toBeTypeOf('function')
    const root = (Panel as () => { type: unknown; props: { className?: string } })()
    for (const cleanup of cleanups) cleanup()
    expect(root.type).toBe('div')
    expect(root.props.className).toBe('zctx-panel')
  })

  it('createPanelComponent: the same React HANDLE under `default` is still no React (no shallow unwrap rescue)', () => {
    expect(createPanelComponent({ default: { get: () => ({}), getSnapshot: () => ({}), subscribe: () => () => undefined } }, async () => '{}')).toBeUndefined()
  })

  it('describeModuleShape reports shape without values and never throws', () => {
    expect(describeModuleShape({})).toContain('keys=(none)')
    expect(describeModuleShape({ default: reactDouble() })).toContain('default.createElement=function')
    expect(describeModuleShape(undefined)).toBe('undefined')
  })
})

/** Client ctx with a working slots facade that keeps every registered component (mirror of client-slot.spec.ts). */
function slotsCtx(): ClientCtx & { registered: { name: string; key: string; component: (...args: never[]) => unknown }[] } {
  const registered: { name: string; key: string; component: (...args: never[]) => unknown }[] = []
  const ctx = {
    registered,
    slots: {
      inject: (_slot: string, register: () => unknown) => {
        register()
        return undefined
      },
      register: (opts: Record<string, unknown>, component: (...args: never[]) => unknown) => {
        registered.push({ name: String(opts.name), key: String(opts.id ?? opts.key), component })
        return undefined
      },
    },
    get: () => undefined,
  }
  return ctx as unknown as ClientCtx & { registered: typeof registered }
}

/** The provider handle the 0.3.0 loader passes under `React` in apply's second argument. */
const reactHandle = (react: unknown) => ({ get: () => react, getSnapshot: () => react, subscribe: () => () => undefined })

/** A React double with the hooks the panel uses; effect cleanups are collected for the caller. */
function statefulReact(): { react: Record<string, unknown>; cleanups: Array<() => void> } {
  const cleanups: Array<() => void> = []
  return {
    cleanups,
    react: {
      ...reactDouble(),
      useState: <T>(initial: T): [T, (next: T) => void] => [initial, () => undefined],
      useEffect: (effect: () => unknown) => {
        const done = effect()
        if (typeof done === 'function') cleanups.push(done as () => void)
      },
    },
  }
}

describe('the loader entry owns its second argument (ZCTX-030RC5)', () => {
  it('applyWith never takes a non-namespace (the React handle) for React — text card only, no half-registered entry', () => {
    const ctx = slotsCtx()
    expect(() => applyWith(ctx, { React: reactHandle(reactDouble()) } as never)).not.toThrow()
    expect(ctx.registered.map((entry) => `${entry.name}:${entry.key}`)).toEqual(['settings.section:dsh-zcontext-summary'])
  })

  it('the committed client bundle was built from the CURRENT client sources — the entry AND its local imports (source↔bundle sync marker)', () => {
    // The shipped-bundle test below reads the COMMITTED dist/client.cjs and so
    // stays green on a stale artifact (review ZCTX-030RC5 S5). tsdown.config.ts
    // writes the digest of the client source closure (line endings normalized)
    // on the bundle's second line and the file list on the third; recompute both
    // with the SAME function. The entry alone was not enough: `../ui/i18n.ts`
    // is bundled too, and an i18n-only change has to move the marker (review N2).
    const bundle = readFileSync(fileURLToPath(new URL('../dist/client.cjs', import.meta.url)), 'utf8')
    const lines = bundle.split('\n')
    const marker = (lines[1] ?? '').match(/^\/\/ zctx-client-source-sha256: ([0-9a-f]{64})$/)?.[1]
    if (marker === undefined) throw new Error('dist/client.cjs line 2 is not the source marker: the artifact predates the marker or was not produced by the current bundler config')
    const listed = (lines[2] ?? '').match(/^\/\/ zctx-client-source-files: (.+)$/)?.[1]
    const digest = clientSourceDigest()
    expect(digest.files).toContain('src/ui/i18n.ts')
    expect(marker).toBe(digest.sha256)
    expect(listed).toBe(digest.files.join(' '))
  })

  it('the SHIPPED bundle under the real 0.3.0 loader call — apply(ctx, { providers }) with provider handles — registers AND renders card, panel and entry', () => {
    // Device evidence (ZCTX-030RC5): the loader calls the top-level `apply`
    // with TWO arguments — `{ providers }` plus non-enumerable handles `React`
    // and `fetchText` — and the defects were render-time crashes ("slot entry
    // crashed in 'sidebar.panellist'" / "in 'main': TypeError: … is not a
    // function"), so registering is not enough: every component is rendered.
    const distPath = fileURLToPath(new URL('../dist/client.cjs', import.meta.url))
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')) as { name: string }
    const loaded: { id: string; factory: (require: (spec: string) => unknown) => Record<string, unknown> }[] = []
    new Function('window', readFileSync(distPath, 'utf8'))({ __ModuleLoader__: { load: (entry: (typeof loaded)[number]) => loaded.push(entry) } })
    expect(loaded).toHaveLength(1)
    expect(loaded[0].id).toBe(pkg.name)

    const { react, cleanups } = statefulReact()
    const exportsObj = loaded[0].factory((spec: string) => {
      if (spec === 'react') return react
      throw new Error(`unexpected module request: ${spec}`)
    })
    const entries = [exportsObj.apply, (exportsObj.fiber as { apply?: unknown } | undefined)?.apply].filter(
      (entry): entry is (ctx: ClientCtx, hostArgument?: unknown) => void => typeof entry === 'function',
    )
    expect(entries).toHaveLength(2)

    // Exactly what the 0.3.0 webview handed over (Object.keys → ["providers"]).
    const hostArgument = Object.defineProperties(
      { providers: {} },
      {
        React: { value: reactHandle(react), enumerable: false },
        fetchText: { value: { get: () => undefined, getSnapshot: () => undefined, subscribe: () => () => undefined }, enumerable: false },
      },
    )
    for (const entry of entries) {
      const ctx = slotsCtx()
      entry(ctx, hostArgument)
      expect(ctx.registered.map((registered) => `${registered.name}:${registered.key}`)).toEqual([
        'settings.section:dsh-zcontext-summary',
        'main:dsh-zcontext.panel',
        'sidebar.panellist:dsh-zcontext.panel',
      ])
      const panel = ctx.registered[1].component() as { type: unknown; props: { className?: string } }
      expect(panel.type).toBe('div')
      expect(panel.props.className).toBe('zctx-panel')
      const icon = ctx.registered[2].component() as { type: unknown; props: { className?: string } } | null
      if (icon === null) throw new Error('the left-menu icon rendered null')
      expect(icon.props.className).toBe('zctx-panel-icon')
    }
    for (const cleanup of cleanups) cleanup()
  })
})
