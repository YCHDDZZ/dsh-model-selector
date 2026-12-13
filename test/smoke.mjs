/**
 * Offline smoke test for the browser half of dsh-model-selector.
 *
 * It loads the real `client.js` inside a stubbed module table, then runs the
 * plugin's `apply` against a fake client context whose `remote` face mirrors
 * the DSH release under test. It catches the class of breakage that removes
 * the composer model seat entirely: a client factory that throws while the
 * shipped picker is disabled by this bundle's patch.
 *
 * Run with any Node >= 22 (no dependencies):
 *   node test/smoke.mjs
 */
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const CLIENT = new URL('../client.js', import.meta.url)

/* ---------- stubs ---------- */

function createSnapshotStore(initial) {
  let state = { ...initial }
  const subscribers = new Set()
  const publish = () => { for (const fn of [...subscribers]) fn() }
  return {
    getSnapshot: () => state,
    set(next) { state = { ...next }; publish() },
    update(mutate) { const draft = { ...state }; mutate(draft); state = { ...draft }; publish() },
    subscribe(fn) { subscribers.add(fn); return () => { subscribers.delete(fn) } },
  }
}

const REACT = {
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useRef: () => ({ current: null }),
  useMemo: fn => fn(),
  useId: () => ':r0:',
  useSyncExternalStore: (_subscribe, get) => get(),
  Component: class { constructor(props) { this.props = props } },
  Fragment: 'Fragment',
  createElement: (type, props, ...children) => ({ type, props, children }),
}

function stubbedRequire(id) {
  switch (id) {
    case 'react': return REACT
    case 'react-dom': return { createPortal: node => node }
    case '@deepseek-ai/cordis':
      return {
        Service: class {
          constructor(ctx, name) { this.ctx = ctx; this.name = name }
        },
      }
    case '@deepseek-ai/dsh-client-store':
      return { createSnapshotStore }
    case '@deepseek-ai/dsh-client-ui-primitives':
      return new Proxy({
        createSnapshotStore,
        rankByName: (rows) => rows,
        observeStickyMenuGroups: () => () => {},
        isMobileDevice: () => false,
      }, {
        // Every primitive component/icon is an opaque stub for this test.
        get: (target, key) => (key in target ? target[key] : function Stub() { return null }),
      })
    default:
      throw new Error(`unexpected module import: ${id}`)
  }
}

function catalogValue() {
  return {
    default: { provider: 'deepseek-account', model: 'deepseek-v4.1-flash' },
    routableProviders: ['deepseek-account'],
    groups: [{
      id: 'deepseek-account',
      name: 'DeepSeek',
      models: [{
        id: 'deepseek-v4.1-flash',
        name: 'DeepSeek V4.1 Flash',
        reasoning: { efforts: [{ id: 'low', name: 'Low' }], defaultEffort: 'low' },
      }],
    }],
    failures: [],
  }
}

/**
 * Build a fake client context that mirrors Cordis' restricted service access:
 * `remote.<namespace>` faces are peer services, so reading one the plugin did
 * not declare in `inject` throws, while `ctx.get(name)` reads it anyway.
 * @param legacy - when true, only the pre-0.2.3 `remote.session.modelCatalog` face exists.
 * @param noGet - when true, the context predates `ctx.get` (property read only).
 */
function createContext({ legacy = false, noGet = false } = {}) {
  const calls = { catalog: 0, legacyCatalog: 0, selectModel: 0, registers: [], slots: [] }
  const sessionService = {
    selectModel: async () => { calls.selectModel += 1; return { ok: true, value: {} } },
  }
  if (legacy) {
    sessionService.modelCatalog = async () => {
      calls.legacyCatalog += 1
      return { ok: true, value: catalogValue() }
    }
  }
  const modelsService = legacy ? undefined : {
    catalog: async () => {
      calls.catalog += 1
      return { ok: true, value: catalogValue() }
    },
  }
  // Namespace services, keyed by service name (`remoteServiceKey(namespace)`).
  const services = { 'remote.session': sessionService }
  if (modelsService !== undefined) services['remote.models'] = modelsService
  // Declared injects: the plugin declares remote + remote.session, never remote.models.
  const declared = new Set(['session'])
  const remote = new Proxy({ $on: () => {} }, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (declared.has(prop)) return services['remote.' + String(prop)]
      if (services['remote.' + String(prop)] !== undefined) {
        throw new Error(`cannot get property "${String(prop)}" without inject`)
      }
      return undefined
    },
  })

  const commandUi = {
    register: spec => { calls.registers.push(spec); return () => {} },
  }
  const slots = {
    inject: (_name, contribute) => contribute(),
    register: (spec, Component) => { calls.slots.push({ spec, Component }); return () => {} },
  }
  const sessions = {
    subagentAddress: () => undefined,
    scope: () => ({ effect: fn => fn() }),
    binding: () => undefined,
  }
  const locale = {
    register: () => () => {},
    bind: () => key => key,
    resolveText: text => String(text),
  }

  const effect = fn => { const cleanup = fn(); return cleanup }
  const plugin = Cls => new Cls(ctx)
  const inject = (_deps, callback) => callback(scope)
  const scope = {
    get: name => (name === 'commandUi' ? commandUi : undefined),
    modelDirectories: undefined,
    sessions,
    slots,
    effect,
  }
  const ctx = {
    effect,
    plugin,
    inject,
    on: () => {},
    remote,
    sessions,
    slots,
    commandUi,
    locale,
  }
  if (!noGet) ctx.get = name => (name === 'commandUi' ? commandUi : services[name])
  // `ctx.plugin(ModelDirectoryResolver)` must expose the service as `modelDirectories`
  // for the later `ctx.inject(['modelDirectories'], ...)` callbacks.
  const pluginWrapped = instance => { plugin(instance); scope.modelDirectories = instance; ctx.modelDirectories = instance }
  ctx.plugin = pluginWrapped
  return { ctx, calls }
}

/* ---------- load the plugin ---------- */

const source = await readFile(CLIENT, 'utf8')
let definition
const fakeWindow = { __ModuleLoader__: { load: value => { definition = value } } }
// eslint-disable-next-line no-new-func
new Function('window', 'console', source)(fakeWindow, console)

assert.ok(definition, 'client.js must register itself through window.__ModuleLoader__')
assert.equal(definition.id, 'dsh-model-selector')

/* ---------- cases ---------- */

function runCase(options) {
  const plugin = definition.factory(stubbedRequire)
  const { ctx, calls } = createContext(options)
  plugin.apply(ctx)
  return { plugin, ctx, calls }
}

// The catalog load settles in a microtask; let it run before asserting.
const tick = () => new Promise(resolve => setImmediate(resolve))

{
  const { plugin, ctx, calls } = runCase({ legacy: false })
  await tick()
  assert.throws(() => ctx.remote.models, /without inject/,
    'the harness must behave like Cordis: the undeclared namespace face throws')
  assert.deepEqual([...plugin.inject], ['commandUi', 'locale', 'sessions', 'slots', 'remote', 'remote.session'])
  assert.ok(calls.catalog > 0, 'the host-generation catalog must come from remote.models.catalog()')
  assert.equal(calls.legacyCatalog, 0)
  assert.equal(calls.registers.length, 2, 'both /model and /provider commands register')
  assert.equal(calls.slots.length, 1, 'the composer model seat registers once')
  assert.equal(calls.slots[0].spec.name, 'conversation.input.model')
  assert.ok(calls.slots[0].spec.children['conversation.input.model.label'])
  assert.ok(calls.slots[0].spec.children['conversation.input.model.options'])
  console.log('ok  current release: remote.models.catalog()')
}

{
  const { calls } = runCase({ legacy: true })
  await tick()
  assert.ok(calls.legacyCatalog > 0, 'older releases fall back to remote.session.modelCatalog()')
  assert.equal(calls.catalog, 0)
  console.log('ok  legacy fallback: remote.session.modelCatalog()')
}

{
  const { calls } = runCase({ legacy: true, noGet: true })
  await tick()
  assert.ok(calls.legacyCatalog > 0, 'a context without ctx.get still reaches the declared namespace face')
  assert.equal(calls.catalog, 0)
  console.log('ok  no ctx.get: declared namespace property read')
}

console.log('\nall smoke checks passed')
