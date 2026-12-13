window.__ModuleLoader__.load({
  id: 'dsh-model-selector',
  factory(require) {
    try {
      return factoryBody(require)
    } catch (error) {
      try {
        console.error('[model-selector] factory failed', error)
        showFailureBadge('MS-FACTORY', error)
      } catch { /* diagnostics only */ }
      throw error
    }
  },
})

/** Temporary diagnostics: a failure badge that survives any fiber teardown. */
function showFailureBadge(label, error) {
  try {
    if (typeof document === 'undefined') return
    const id = 'dsh-ms-fail'
    let el = document.getElementById(id)
    if (!el) {
      el = document.createElement('div')
      el.id = id
      el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;background:#dc2626;color:#fff;' +
        "font:11px/1.4 ui-monospace,monospace;padding:4px 8px;border-radius:4px;max-width:70vw;" +
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none'
      document.body.appendChild(el)
    }
    const message = error && error.message ? error.message : String(error)
    el.textContent = '[' + label + '] ' + message
    el.title = error && error.stack ? error.stack : message
  } catch { /* diagnostics only */ }
}

function factoryBody(require) {
    const React = require('react')
    const {
      useState, useEffect, useLayoutEffect, useRef, useMemo, useId, useSyncExternalStore, Component,
    } = React
    const { createPortal } = require('react-dom')
    const { Service } = require('@deepseek-ai/cordis')
    const { createSnapshotStore } = require('@deepseek-ai/dsh-client-store')
    const P = require('@deepseek-ai/dsh-client-ui-primitives')
    const {
      MenuSurface, MenuGroup, Input, StateDot, Toast, Tag,
      IconDataOutlineRegular, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular,
      IconCheckOutlineRegular, IconCloseFillRegular, IconWarningOutlineRegular,
      rankByName, observeStickyMenuGroups, isMobileDevice,
    } = P

    /** clsx is not a system module; a tiny joiner covers our usage. */
    const cx = (...parts) => parts.filter(Boolean).join(' ')
    /** Escape an attribute-selector value without touching the global CSS namespace. */
    const escapeAttr = (value) => String(value).replace(/["\\]/g, (c) => '\\' + c)

    /* ---------- strings (official wording + provider-pane additions) ---------- */
    const TEXTS = {
      zh: {
        'provider.account': 'DeepSeek 账号',
        'command.model.label': '模型',
        'command.model.description': '选择本会话使用的模型',
        'command.provider.label': '厂商',
        'command.provider.description': '选择 API 厂商并加载其默认模型',
        'trigger.fallback': '请选择模型',
        'trigger.loading': '正在加载模型…',
        'trigger.selectAria': '请选择模型',
        'trigger.aria': '选择模型，当前 {model}',
        'menu.aria': '选择 API 厂商',
        'menu.model': '模型',
        'menu.effort': '推理等级',
        'effort.providerDefault': 'Default',
        'status.loading': '正在刷新模型列表…',
        'error.action': '模型操作失败：{message}',
        'error.sessionInUse': '当前会话已被占用，可能是其他正在运行的 DSH 导致的（如其他 dsh web、桌面端），请退出其他正在运行的 DSH 后重试。',
        'retry': '重试',
        'warning.groupLoad': '{name} 加载失败：{message}',
        'option.loadError': '目录加载失败：{message}',
        'search.placeholder': '搜索模型…',
        'search.clear': '清除搜索',
        'search.empty': '没有匹配的模型。',
        'empty.models': '暂无可用模型',
        'empty.efforts': '当前模型未提供推理等级。',
        'provider.title': 'API 厂商',
        'provider.count': '{count} 个模型',
        'provider.current': '当前',
      },
      en: {
        'provider.account': 'DeepSeek Account',
        'command.model.label': 'Model',
        'command.model.description': 'Select the model for this conversation',
        'command.provider.label': 'Provider',
        'command.provider.description': 'Choose an API provider and load its default model',
        'trigger.fallback': 'Select model',
        'trigger.loading': 'Loading models…',
        'trigger.selectAria': 'Select model',
        'trigger.aria': 'Select model, current {model}',
        'menu.aria': 'Select API provider',
        'menu.model': 'Model',
        'menu.effort': 'Effort',
        'effort.providerDefault': 'Default',
        'status.loading': 'Refreshing model list…',
        'error.action': 'Model operation failed: {message}',
        'error.sessionInUse': 'This session is already in use, possibly by another running DSH instance (such as dsh web or the desktop app). Quit other running DSH instances and try again.',
        'retry': 'Retry',
        'warning.groupLoad': '{name} failed to load: {message}',
        'option.loadError': 'Catalog failed to load: {message}',
        'search.placeholder': 'Search models…',
        'search.clear': 'Clear search',
        'search.empty': 'No matching models.',
        'empty.models': 'No models available.',
        'empty.efforts': 'This model provides no reasoning effort levels.',
        'provider.title': 'API Provider',
        'provider.count': '{count} models',
        'provider.current': 'Current',
      },
    }

    /* ---------- official ModelSelect styles, prefixed dshms- ---------- */
    const SEAT_CSS = `
.dshms-root{position:relative;min-width:0}
.dshms-trigger{anchor-name:var(--dsh-model-anchor);display:flex;align-items:center;gap:4px;min-width:0;max-width:360px;height:28px;padding:0 4px 0 8px;border:none;border-radius:var(--dsw-radius-sm);outline:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;font-weight:400;cursor:pointer}
@media (hover:hover){.dshms-trigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dshms-trigger:focus-visible:not([data-selection-focus]){box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.dshms-trigger:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.dshms-triggerLabel{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshms-triggerLabel,.dshms-triggerEffort{display:var(--dsh-composer-model-text-display,block)}
.dshms-triggerEffort{flex-shrink:1000;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-caption)}
.dshms-triggerIcon{display:var(--dsh-composer-model-icon-display,none);flex:0 0 auto}
.dshms-chevron{flex:0 0 auto;color:var(--dsw-alias-label-caption);transition:transform 120ms ease}
.dshms-chevronOpen{transform:rotate(180deg)}
.dshms-menu{box-sizing:border-box;position:fixed;position-anchor:var(--dsh-model-anchor);top:max(12px,var(--dsh-frame-overlay-top,12px));left:12px;right:anchor(right);bottom:calc(anchor(top) + 8px);align-self:safe end;justify-self:safe end;margin:0;z-index:1100;display:flex;flex-direction:column;width:fit-content;height:fit-content;min-width:min(520px,calc(100vw - 24px));max-width:min(720px,calc(100vw - 24px));max-height:min(420px,calc(100dvh - 96px));overflow:hidden;padding:4px;border:0;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
.dshms-columns{display:flex;flex-direction:row;align-items:stretch;flex:1 1 auto;min-height:0;gap:2px}
.dshms-colModels{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0}
.dshms-colSide{display:flex;flex-direction:column;flex:0 0 auto;width:244px;min-height:0;border-left:1px solid var(--dsw-alias-border-l1);padding-left:2px}
.dshms-colSide .dshms-providers{flex:1 1 auto;min-height:0}
.dshms-colBottom{flex:none;margin-top:2px;padding-top:2px;border-top:1px solid var(--dsw-alias-border-l1)}
.dshms-providerRow{min-height:42px}
.dshms-providerCount{color:var(--dsw-alias-label-caption);font-size:11px;line-height:14px}
.dshms-status,.dshms-empty{padding:8px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.dshms-error,.dshms-warning{display:flex;align-items:flex-start;justify-content:space-between;gap:6px;margin-bottom:3px;padding:6px 7px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px}
.dshms-warning{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-state-warn-label)}
.dshms-retry{flex:0 0 auto;padding:0;border:none;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.dshms-searchRow{position:relative;flex-shrink:0;margin:2px 0 3px;display:flex;align-items:center;gap:2px}
.dshms-searchRow .dshms-search{display:flex;flex:1 1 auto;min-width:0;height:auto;padding:5px 7px;border:0 solid transparent;border-radius:var(--dsw-radius-md);background:transparent}
.dshms-searchRow .dshms-searchWithQuery{padding-right:34px}
.dshms-searchClear{position:absolute;top:50%;right:4px;transform:translateY(-50%);display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:none;border-radius:50%;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dshms-searchClear:focus-visible{outline:none;background:var(--dsw-alias-interactive-bg-hover)}
@media (hover:hover){.dshms-searchClear:hover{outline:none;background:var(--dsw-alias-interactive-bg-hover)}}
.dshms-searchRow .dshms-search:focus-within{border-color:transparent}
.dshms-searchRow .dshms-search input{padding:0;font-size:12px;line-height:normal}
@media (pointer:coarse){.dshms-searchRow .dshms-search input{font-size:16px}}
.dshms-searchRow .dshms-search input::placeholder{color:var(--dsw-alias-label-caption)}
.dshms-groups:not([hidden]){min-height:0;overflow-x:hidden;overflow-y:auto}
.dshms-option{box-sizing:border-box;display:flex;align-items:center;gap:6px;width:auto;min-width:100%;min-height:34px;padding:5px 7px;border:none;border-radius:var(--dsw-radius-md);outline:none;background:transparent;color:inherit;text-align:left;cursor:pointer}
.dshms-option:focus-visible,.dshms-optionActive:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dshms-modelOption{max-width:100%}
@media (hover:hover){.dshms-option:not(.dshms-modelOption):hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dshms-selected{background:transparent}
.dshms-option:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.dshms-optionCopy{display:flex;flex:1;flex-direction:column;min-width:0}
.dshms-modelName{overflow:hidden;color:inherit;font-size:13px;line-height:18px;font-weight:400;text-overflow:ellipsis;white-space:nowrap}
.dshms-badgedName{display:inline-flex;align-items:center;max-width:100%;gap:4px;vertical-align:baseline;white-space:nowrap}
.dshms-badgedNameText{min-width:0;overflow:hidden;text-overflow:ellipsis}
.dshms-badge{flex:none}
.dshms-check{display:grid;place-items:center;flex:0 0 14px;color:var(--dsw-alias-label-primary)}
.dshms-check svg{width:14px;height:14px}
.dshms-cell{box-sizing:border-box;display:flex;align-items:center;gap:6px;width:auto;min-width:100%;height:34px;padding:0 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;cursor:pointer;text-align:left;outline:none}
.dshms-cell:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
@media (hover:hover){.dshms-cell:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshms-cellLabel{flex:0 0 auto;white-space:nowrap}
.dshms-cellValue{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;color:var(--dsw-alias-label-tertiary)}
.dshms-cellChevron{flex:0 0 auto;width:12px;height:12px;color:var(--dsw-alias-menu-icon)}
`

    /* Shared provider display order (official provider-order semantics). */
    const orderModelProviders = (groups) => groups.toSorted((left, right) =>
      (left.id === 'deepseek-account' ? 0 : left.id === 'deepseek-official' ? 1 : 2)
        - (right.id === 'deepseek-account' ? 0 : right.id === 'deepseek-official' ? 1 : 2))

    /** One selectable row's id: an opaque row key (resolved by lookup, never parsed). */
    const rowId = (providerId, modelId) => `${providerId}/${modelId}`

    /* ---------- per-session model directory stack (ported from the shipped plugin) ---------- */

    /** One Host-generation model catalog shared by every Session selector. */
    class ModelCatalogDirectory {
      constructor(ctx) {
        this.ctx = ctx
        this.store = createSnapshotStore({ value: null, status: 'idle', error: null })
        this.reasoning = new Map()
        this.generation = 0
        this.inflight = undefined
      }
      reasoningFor(selection) {
        return this.reasoning.get(JSON.stringify([selection.provider, selection.model]))
      }
      /**
       * Resolve the Host-generation catalog route of the running release.
       * 0.2.3 moved it from `remote.session.modelCatalog` to the
       * `remote.models` namespace; the older face is kept as a fallback so one
       * build serves both. `undefined` means this release exposes neither.
       *
       * `remote.<namespace>` are peer Cortex services, not plain properties:
       * reading one the plugin did not declare in `inject` throws on a
       * restricted context, which is why this probes through `ctx.get` (no
       * inject requirement) and only then falls back to the property read.
       */
      catalogRoute() {
        const ctx = this.ctx
        const service = (name) => {
          try {
            if (typeof ctx.get === 'function') {
              const value = ctx.get(name)
              if (value !== undefined && value !== null) return value
            }
          } catch { /* fall through to the property read */ }
          try {
            return ctx.remote?.[name.slice('remote.'.length)]
          } catch { return undefined }
        }
        const models = service('remote.models')
        if (models !== undefined && models !== null && typeof models.catalog === 'function') {
          return () => models.catalog()
        }
        const session = service('remote.session')
        if (session !== undefined && session !== null && typeof session.modelCatalog === 'function') {
          return () => session.modelCatalog()
        }
        return undefined
      }
      /** Why {@link catalogRoute} found nothing, for the in-menu error strip. */
      catalogDiagnostics() {
        const describe = (name) => {
          try {
            const value = typeof this.ctx.get === 'function' ? this.ctx.get(name) : undefined
            if (value === undefined || value === null) return name + '=absent'
            const methods = Object.keys(value).filter(key => typeof value[key] === 'function')
            return name + '=[' + methods.slice(0, 8).join(',') + ']'
          } catch (error) {
            return name + '=error(' + (error && error.message ? error.message : String(error)) + ')'
          }
        }
        return 'ctx.get=' + typeof this.ctx.get + ', ' + describe('remote.models') + ', ' + describe('remote.session')
      }
      load() {
        const snapshot = this.store.getSnapshot()
        if (snapshot.status === 'ready' && snapshot.value !== null) return Promise.resolve(snapshot.value)
        if (this.inflight !== undefined) return this.inflight
        const generation = this.generation
        this.store.update((draft) => { draft.status = 'loading'; draft.error = null })
        const route = this.catalogRoute()
        // Never throw synchronously: the resolver mounts from a constructor.
        const operation = (route === undefined
          ? Promise.reject(new Error('no model catalog route on this DSH release (' + this.catalogDiagnostics() + ')'))
          : Promise.resolve().then(route)
        ).then((response) => {
          if (!response.ok) throw new Error(response.error.code + ': ' + response.error.message)
          if (generation === this.generation) {
            for (const group of response.value.groups) {
              for (const model of group.models) {
                this.reasoning.set(JSON.stringify([group.id, model.id]), model.reasoning)
              }
            }
            this.store.set({ value: response.value, status: 'ready', error: null })
          }
          return response.value
        }).catch((error) => {
          if (generation === this.generation) {
            this.store.update((draft) => {
              draft.status = 'error'
              draft.error = error instanceof Error ? error.message : String(error)
            })
          }
          throw error
        }).finally(() => {
          if (generation === this.generation && this.inflight === operation) this.inflight = undefined
        })
        this.inflight = operation
        return operation
      }
      invalidate(clear = false) {
        this.generation += 1
        this.inflight = undefined
        const value = clear ? null : this.store.getSnapshot().value
        this.store.set({ value, status: 'idle', error: null })
      }
      refresh() {
        this.invalidate()
        void this.load().catch(() => { /* the selector exposes the shared error */ })
      }
      resetGeneration() {
        this.reasoning.clear()
        this.invalidate(true)
        void this.load().catch(() => { /* the selector exposes the shared error */ })
      }
    }

    /** Per-session model directory: the ONE state both selection entries share. */
    class ModelDirectory {
      constructor(remoteSession, sessionId, available, catalog, projected, isBlank) {
        this.remoteSession = remoteSession
        this.sessionId = sessionId
        this.availableFn = available
        this.catalog = catalog
        this.projected = projected
        this.isBlankFn = isBlank
        this.generation = 0
        this.disposed = false
        this.store = createSnapshotStore({
          current: null, routable: null, groups: [], failures: [], status: 'idle', pending: null, error: null,
        })
        this.unsubscribeCatalog = catalog.store.subscribe(() => { this.syncInputs() })
        this.unsubscribeSelection = projected.subscribe(() => { this.syncInputs() })
        this.syncInputs()
      }
      async load() {
        this.assertAvailable()
        await this.catalog.load()
        this.syncInputs()
        return this.store.getSnapshot()
      }
      async select(selection) {
        this.assertAvailable()
        const generation = ++this.generation
        this.store.update((s) => { s.status = 'selecting'; s.pending = selection; s.error = null })
        const result = await this.remoteSession.selectModel({
          sessionId: this.sessionId,
          provider: selection.provider,
          model: selection.model,
          ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
        })
        if (this.disposed || generation !== this.generation) {
          return result.ok ? { ok: true, value: undefined } : result
        }
        if (!result.ok) {
          this.store.update((s) => {
            s.status = 'error'
            s.pending = null
            s.error = result.error.code + ': ' + result.error.message
          })
          return result
        }
        this.store.update((s) => { s.status = 'ready'; s.pending = null; s.error = null })
        this.syncInputs()
        return { ok: true, value: undefined }
      }
      resetConnected() {
        if (this.disposed) return
        ++this.generation
        this.store.update((state) => {
          if (state.status === 'selecting') state.status = 'idle'
          state.pending = null
          state.error = null
        })
        this.syncInputs()
      }
      dispose() {
        this.disposed = true
        this.unsubscribeSelection()
        this.unsubscribeCatalog()
      }
      assertAvailable() {
        if (!this.availableFn()) {
          throw new Error('model selection is unavailable for addressed subagent sessions')
        }
      }
      syncInputs() {
        if (this.disposed) return
        const catalog = this.catalog.store.getSnapshot()
        const projected = this.projected.getSnapshot()
        const intended = (projected !== undefined && projected !== null ? projected.next : undefined)
          ?? (catalog.value !== null ? catalog.value.default : undefined)
        const reasoning = intended === undefined ? undefined : this.catalog.reasoningFor(intended)
        const effort = intended?.reasoningEffort ?? reasoning?.defaultEffort
        const retainedEffort = effort === undefined ? undefined
          : reasoning?.efforts.find(level => level.id === effort)?.name ?? effort
        if (catalog.status !== 'ready' || catalog.value === null || projected === undefined || projected === null) {
          this.store.set({
            current: catalog.value === null ? null : this.store.getSnapshot().current,
            ...(retainedEffort === undefined ? {} : { retainedEffort }),
            routable: null,
            groups: catalog.value?.groups ?? [],
            failures: catalog.value?.failures ?? [],
            status: catalog.status === 'error' ? 'error' : 'loading',
            pending: this.store.getSnapshot().pending,
            error: catalog.error,
          })
          return
        }
        const selection = projected.next ?? catalog.value.default
        const routable = catalog.value.groups.some(group => group.id === selection.provider
          && group.models.some(model => model.id === selection.model))
        this.store.set({
          current: selection,
          ...(retainedEffort === undefined ? {} : { retainedEffort }),
          routable,
          groups: catalog.value.groups,
          failures: catalog.value.failures,
          status: this.store.getSnapshot().status === 'selecting' ? 'selecting' : 'ready',
          pending: this.store.getSnapshot().pending,
          error: null,
        })
      }
    }

    /** Root owner of per-session ModelDirectory instances (`ctx.modelDirectories`). */
    class ModelDirectoryResolver extends Service {
      static inject = ['sessions', 'remote', 'remote.session']
      constructor(ctx) {
        super(ctx, 'modelDirectories')
        this.directories = new Map()
        this.catalog = new ModelCatalogDirectory(ctx)
        void this.catalog.load().catch(() => { /* selectors expose the shared error */ })
        ctx.on('connection/reset', () => {
          this.catalog.resetGeneration()
          for (const directory of this.directories.values()) directory.resetConnected()
        })
        ctx.remote.$on('llm/adapters-updated', () => { this.catalog.refresh() })
        ctx.remote.$on('llm/models-updated', () => { this.catalog.refresh() })
        ctx.remote.$on('settings/document-updated', () => { this.catalog.refresh() })
        ctx.remote.$on('credentials/record-updated', () => { this.catalog.refresh() })
        ctx.remote.$on('credentials/reference-updated', () => { this.catalog.refresh() })
      }
      directoryFor(sessionId) {
        const sessions = this.ctx.sessions
        const actx = sessions.scope(sessionId)
        if (actx === undefined) throw new Error(`model-selector: session "${String(sessionId)}" resolved no scope`)
        const binding = sessions.binding(sessionId)
        if (binding === undefined) throw new Error(`model-selector: session "${String(sessionId)}" resolved no binding`)
        const existing = this.directories.get(binding)
        if (existing !== undefined) return existing
        const directory = new ModelDirectory(
          this.ctx.remote.session,
          sessionId,
          () => sessions.subagentAddress(sessionId) === undefined,
          this.catalog,
          binding.session.projections.faceOf('modelSelection'),
          () => binding.session.getSnapshot().blank,
        )
        this.directories.set(binding, directory)
        actx.effect(() => () => {
          directory.dispose()
          this.directories.delete(binding)
        }, 'model-selector: session directory')
        return directory
      }
    }

    /** Flatten the directory into popup rows; failure rows are listed but never selectable. */
    function optionsOf(directory, t) {
      const rows = []
      for (const group of orderModelProviders(directory.groups)) {
        const name = group.id === 'deepseek-account' ? t('provider.account') : group.name
        for (const model of group.models) {
          rows.push({
            id: rowId(group.id, model.id),
            label: model.name,
            group: { name: group.id, label: name },
            ...(directory.current !== null
              && directory.current.provider === group.id
              && directory.current.model === model.id
              ? { active: true } : {}),
          })
        }
      }
      for (const failure of directory.failures) {
        rows.push({
          id: `failure/${failure.id}`,
          label: failure.id === 'deepseek-account' ? t('provider.account') : failure.name,
          detail: t('option.loadError', { message: failure.message }),
        })
      }
      return rows
    }

    /** Resolve a picked row back to its model selection by matching the loaded groups. */
    function selectionOf(state, id) {
      for (const group of state.groups) {
        for (const model of group.models) {
          if (rowId(group.id, model.id) !== id) continue
          const sameRoute = state.current?.provider === group.id && state.current.model === model.id
          const reasoningEffort = sameRoute
            ? state.current?.reasoningEffort ?? model.reasoning?.defaultEffort
            : model.reasoning?.defaultEffort
          return {
            provider: group.id,
            model: model.id,
            ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
          }
        }
      }
      return undefined
    }

    /* ---------- two-column picker (providers left, models right) ---------- */
    function Picker({ locked, available, directory, load, select, resolveText, t, renderSlot }) {
      const state = useSyncExternalStore(
        fn => directory.subscribe(fn),
        () => directory.getSnapshot(),
      )
      const id = useId()
      const anchorStyle = { '--dsh-model-anchor': `--dsh-model-${id.replaceAll(':', '')}` }

      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const searchRef = useRef(null)
      const menuRef = useRef(null)
      const groupsRef = useRef(null)
      const modelRefs = useRef([])
      const lastActionRef = useRef('load')
      const toastSeq = useRef(0)

      const [open, setOpen] = useState(false)
      const [providerId, setProviderId] = useState(null)
      const [rightMode, setRightMode] = useState('models') // 'models' | 'effort'
      const [query, setQuery] = useState('')
      const [highlightedIndex, setHighlightedIndex] = useState(null)
      const [selectionFocus, setSelectionFocus] = useState(false)
      const [toast, setToast] = useState(null)

      const groups = useMemo(() => orderModelProviders(state.groups).map(group => ({
        ...group,
        name: group.id === 'deepseek-account' ? t('provider.account') : group.name,
      })), [state.groups, t])
      const current = state.current
      const pending = state.pending
      const busy = state.status === 'selecting'

      const currentGroup = current ? groups.find(g => g.id === current.provider) : null
      const currentModel = currentGroup && current
        ? currentGroup.models.find(m => m.id === current.model) : null
      const reasoning = currentModel ? currentModel.reasoning : undefined
      const effectiveEffort = current ? current.reasoningEffort : undefined

      const providerGroup = providerId ? groups.find(g => g.id === providerId) : null
      const providerModels = providerGroup ? providerGroup.models : []
      const showSearch = rightMode === 'models' && providerModels.length > 4
      const filteredModels = useMemo(
        () => rankByName(providerModels, showSearch ? query.trim() : ''),
        [providerModels, query, showSearch],
      )
      const currentVisibleIndex = filteredModels.findIndex(m =>
        current && current.provider === providerId && current.model === m.id)
      const activeModelIndex = Math.min(
        highlightedIndex ?? Math.max(0, currentVisibleIndex),
        filteredModels.length - 1,
      )

      const effortChoices = useMemo(() => reasoning === undefined ? [] : [
        ...(reasoning.defaultEffort === undefined
          ? [] : [{ key: 'provider-default', effort: undefined, label: t('effort.providerDefault') }]),
        ...reasoning.efforts.map(effort => ({
          key: `effort:${effort.id}`, effort: effort.id, label: effort.name,
        })),
      ], [reasoning, t])

      useEffect(() => {
        if (!showSearch) { setQuery(''); setHighlightedIndex(null) }
      }, [showSearch])

      useEffect(() => {
        const viewport = groupsRef.current
        if (viewport === null) return undefined
        return observeStickyMenuGroups(viewport)
      }, [available, open, rightMode, filteredModels])

      useLayoutEffect(() => {
        if (open && rightMode === 'models' && activeModelIndex >= 0) {
          modelRefs.current[activeModelIndex]?.scrollIntoView({ block: 'nearest' })
        }
      }, [open, rightMode, activeModelIndex, filteredModels])

      if (!available) return null

      const show = () => {
        setSelectionFocus(false)
        triggerRef.current?.focus()
        setQuery('')
        setHighlightedIndex(null)
        setProviderId(current?.provider ?? groups[0]?.id ?? null)
        setRightMode('models')
        setOpen(true)
        reload()
      }

      const changeQuery = (next) => {
        setQuery(next)
        setHighlightedIndex(0)
      }

      const close = (restoreFocus = false) => {
        setOpen(false)
        if (restoreFocus) queueMicrotask(() => { triggerRef.current?.focus() })
      }

      const closeAfterSelection = () => {
        setSelectionFocus(true)
        close(true)
      }

      const pickProvider = (nextProviderId) => {
        setQuery('')
        setHighlightedIndex(null)
        setProviderId(nextProviderId)
        setRightMode('models')
      }

      const pickEffort = () => {
        setHighlightedIndex(null)
        setRightMode(rightMode === 'effort' ? 'models' : 'effort')
      }

      const moveFocus = (offset) => {
        const items = Array.from(menuRef.current?.querySelectorAll(
          'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled]), button[role="switch"]:not([disabled])',
        ) ?? [])
        if (items.length === 0) return
        const active = items.findIndex(item => item === document.activeElement)
        const next = active === -1
          ? (offset > 0 ? 0 : items.length - 1)
          : (active + offset + items.length) % items.length
        items[next]?.focus()
      }

      const onRootKeyDown = (event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          close(true)
          return
        }
        if (!open) return
        if (showSearch && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault()
          if (!busy && filteredModels.length > 0) {
            const direction = event.key === 'ArrowDown' ? 1 : -1
            setHighlightedIndex((activeModelIndex + direction + filteredModels.length) % filteredModels.length)
            searchRef.current?.focus()
          }
          return
        }
        if (showSearch && event.target instanceof HTMLInputElement
          && (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey))) {
          if (event.key === 'Tab' && filteredModels.length === 0) return
          event.preventDefault()
          const highlighted = filteredModels[activeModelIndex]
          if (!busy && highlighted !== undefined) choose({ provider: providerId, model: highlighted.id })
          return
        }
        if (event.key === 'Tab') {
          if (event.shiftKey) {
            // Backwards Tab leaves the card to the trigger.
            return
          }
          const focused = document.activeElement
          const rows = Array.from(menuRef.current?.querySelectorAll(
            'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled]), button[role="switch"]:not([disabled])',
          ) ?? [])
          if (focused instanceof HTMLButtonElement && rows.includes(focused)) {
            event.preventDefault()
            focused.click()
            return
          }
          if (focused !== triggerRef.current) return
          event.preventDefault()
          if (showSearch) {
            setHighlightedIndex(null)
            searchRef.current?.focus()
            return
          }
          const checked = menuRef.current?.querySelector('[role="menuitemradio"][aria-checked="true"]:not([disabled])')
          ;(checked ?? rows.find(item => !item.disabled))?.focus()
          return
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          moveFocus(event.key === 'ArrowDown' ? 1 : -1)
        }
      }

      const onBlur = (event) => {
        if (event.relatedTarget instanceof Node && (
          rootRef.current?.contains(event.relatedTarget) === true
          || menuRef.current?.contains(event.relatedTarget) === true
        )) return
        close()
      }

      const settleSelection = (result) => {
        if (result === undefined) return
        if (result.ok) {
          if (rootRef.current !== null) closeAfterSelection()
          return
        }
        const { error } = result
        toastSeq.current += 1
        setToast({
          seq: toastSeq.current,
          text: error.code === 'session/writer-held'
            ? t('error.sessionInUse')
            : t('error.action', { message: `${error.code}: ${error.message}` }),
        })
      }

      const submit = (selection) => {
        lastActionRef.current = 'select'
        setSelectionFocus(true)
        triggerRef.current?.focus()
        void select(selection).then(settleSelection)
      }

      const choose = (selection) => {
        if (state.current
          && state.current.provider === selection.provider
          && state.current.model === selection.model
          && state.current.reasoningEffort === selection.reasoningEffort) {
          closeAfterSelection()
          return
        }
        submit(selection)
      }

      const chooseEffort = (effort) => {
        if (current === null) return
        if (effectiveEffort === effort) {
          closeAfterSelection()
          return
        }
        submit({
          provider: current.provider,
          model: current.model,
          ...(effort === undefined ? {} : { reasoningEffort: effort }),
        })
      }

      const reload = () => {
        lastActionRef.current = 'load'
        load()
      }

      const renderModelLabel = (provider, model, placement, selected) => (
        React.createElement('span', { 'data-provider-id': provider.id, 'data-model-id': model.id },
          renderSlot
            ? renderSlot('conversation.input.model.label', { provider, model, placement, selected }, {
                fallback: model.badge === undefined ? model.name : (
                  React.createElement('span', { className: 'dshms-badgedName' },
                    placement === 'trigger'
                      ? [
                          React.createElement(Tag, { className: 'dshms-badge', tone: model.badge.tone, key: 'badge' }, resolveText(model.badge.text)),
                          ' ',
                        ]
                      : null,
                    React.createElement('span', { className: 'dshms-badgedNameText' }, model.name),
                    placement === 'trigger' ? null : [
                      ' ',
                      React.createElement(Tag, { className: 'dshms-badge', tone: model.badge.tone, key: 'badge' }, resolveText(model.badge.text)),
                    ],
                  )
                ),
              })
            : model.name
        )
      )

      const waiting = currentModel === undefined && state.status === 'loading'
      const modelLabel = waiting
        ? t('trigger.loading')
        : currentModel
          ? currentModel.name
          : t('trigger.fallback')
      const effortLabel = currentModel === undefined
        ? undefined
        : reasoning === undefined
          ? state.retainedEffort
          : effectiveEffort === undefined
            ? t('effort.providerDefault')
            : reasoning.efforts.find(level => level.id === effectiveEffort)?.name ?? effectiveEffort
      const triggerLabel = effortLabel === undefined ? modelLabel : `${modelLabel} · ${effortLabel}`

      const errorRetry = state.error !== null && lastActionRef.current === 'load'
        ? React.createElement('div', { className: 'dshms-error' },
            React.createElement('span', null, t('error.action', { message: state.error })),
            React.createElement('button', { type: 'button', className: 'dshms-retry', onClick: reload }, t('retry')))
        : null

      const searchRow = showSearch
        ? React.createElement('div', { className: 'dshms-searchRow' },
            React.createElement(Input, {
              ref: searchRef,
              className: cx('dshms-search', query !== '' && 'dshms-searchWithQuery'),
              type: 'text',
              role: 'searchbox',
              'aria-label': t('search.placeholder'),
              'aria-controls': `${id}-models`,
              'aria-activedescendant': activeModelIndex < 0 ? undefined : `${id}-model-${activeModelIndex}`,
              placeholder: t('search.placeholder'),
              value: query,
              readOnly: busy,
              onChange: event => { changeQuery(event.target.value) },
            }),
            query !== '' && React.createElement('button', {
              type: 'button',
              className: 'dshms-searchClear',
              'aria-label': t('search.clear'),
              disabled: busy,
              onClick: () => { changeQuery(''); searchRef.current?.focus() },
            }, React.createElement(IconCloseFillRegular)),
          )
        : null

      return React.createElement('div', {
        ref: rootRef,
        className: 'dshms-root',
        onKeyDown: onRootKeyDown,
        onBlur,
        onMouseDown: (event) => {
          if (event.target instanceof Element && event.target.closest('button') !== null) event.preventDefault()
        },
      },
        React.createElement('button', {
          ref: triggerRef,
          type: 'button',
          className: 'dshms-trigger',
          style: anchorStyle,
          'aria-label': current ? t('trigger.aria', { model: triggerLabel }) : t('trigger.selectAria'),
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': open ? `${id}-menu` : undefined,
          title: triggerLabel,
          'aria-busy': busy,
          'data-selection-focus': selectionFocus ? '' : undefined,
          onBlur: () => { setSelectionFocus(false) },
          disabled: locked,
          onClick: () => { if (open) close(true); else show() },
        },
          React.createElement(IconDataOutlineRegular, { className: 'dshms-triggerIcon', size: 16 }),
          React.createElement('span', { className: 'dshms-triggerLabel' },
            current && currentGroup && currentModel
              ? renderModelLabel(currentGroup, currentModel, 'trigger', true)
              : modelLabel),
          effortLabel !== undefined && React.createElement('span', { className: 'dshms-triggerEffort' }, effortLabel),
          busy
            ? React.createElement(StateDot, { state: 'ongoing' })
            : React.createElement(IconChevronDownOutlineRegular, { className: cx('dshms-chevron', open && 'dshms-chevronOpen') }),
        ),

        open ? createPortal(
          React.createElement(MenuSurface, {
            ref: menuRef,
            id: `${id}-menu`,
            className: 'dshms-menu',
            style: anchorStyle,
            role: 'group',
            'aria-label': t('menu.aria'),
            'aria-busy': state.status === 'loading' || busy,
          },
            React.createElement('div', { className: 'dshms-columns' },
              // Left column: the picked provider's models, or the effort levels.
              React.createElement('div', { className: 'dshms-colModels' },
                rightMode === 'models'
                  ? React.createElement(React.Fragment, null,
                      searchRow,
                      state.status === 'loading'
                        ? React.createElement('div', { className: 'dshms-status' }, t('status.loading'))
                        : null,
                      errorRetry,
                      state.failures.map(failure => (
                        React.createElement('div', { className: 'dshms-warning', key: failure.id },
                          React.createElement('span', null, t('warning.groupLoad', { name: failure.name, message: failure.message })),
                          React.createElement('button', { type: 'button', className: 'dshms-retry', onClick: reload }, t('retry')))
                      )),
                      React.createElement('div', {
                        ref: groupsRef,
                        id: `${id}-models`,
                        className: cx('dshms-groups', 'scrollable'),
                        role: 'menu',
                        'aria-label': t('menu.model'),
                        hidden: filteredModels.length === 0,
                      },
                        React.createElement(MenuGroup, { label: providerGroup?.name ?? '' },
                          filteredModels.map((model, index) => {
                            const selected = current !== null
                              && current.provider === providerId
                              && current.model === model.id
                            return React.createElement('button', {
                              type: 'button',
                              role: 'menuitemradio',
                              'aria-checked': selected,
                              id: `${id}-model-${index}`,
                              tabIndex: showSearch ? -1 : 0,
                              onFocus: () => { setHighlightedIndex(index) },
                              'data-highlighted': index === activeModelIndex ? '' : undefined,
                              className: cx('dshms-option', 'dshms-modelOption', selected && 'dshms-selected', index === activeModelIndex && 'dshms-optionActive'),
                              onMouseMove: busy || index === activeModelIndex ? undefined : () => {
                                if (showSearch) setHighlightedIndex(index)
                                else modelRefs.current[index]?.focus()
                              },
                              key: model.id,
                              title: model.name,
                              disabled: busy,
                              ref: (node) => { modelRefs.current[index] = node },
                              onClick: () => { choose({ provider: providerId, model: model.id }) },
                            },
                              React.createElement('span', { className: 'dshms-optionCopy' },
                                React.createElement('span', { className: 'dshms-modelName' },
                                  renderModelLabel(providerGroup, model, 'option', selected))),
                              React.createElement('span', { className: 'dshms-check' },
                                pending !== null && pending.provider === providerId && pending.model === model.id
                                  ? React.createElement(StateDot, { state: 'ongoing' })
                                  : selected ? React.createElement(IconCheckOutlineRegular) : null),
                            )
                          }),
                        ),
                      ),
                      state.status === 'ready' && filteredModels.length === 0
                        ? React.createElement('div', { className: 'dshms-empty', role: 'status' },
                            t(providerModels.length === 0 ? 'empty.models' : 'search.empty'))
                        : null,
                    )
                  : React.createElement('div', { className: cx('dshms-groups', 'scrollable') },
                      React.createElement(MenuGroup, { label: t('menu.effort') },
                        effortChoices.map(level => {
                          const selected = effectiveEffort === level.effort
                          return React.createElement('button', {
                            type: 'button',
                            role: 'menuitemradio',
                            'aria-checked': selected,
                            className: cx('dshms-option', selected && 'dshms-selected'),
                            key: level.key,
                            disabled: busy,
                            onClick: () => { chooseEffort(level.effort) },
                          },
                            React.createElement('span', { className: 'dshms-optionCopy' },
                              React.createElement('span', { className: 'dshms-modelName' }, level.label)),
                            React.createElement('span', { className: 'dshms-check' },
                              pending !== null && pending.provider === current?.provider
                                && pending.model === current.model && pending.reasoningEffort === level.effort
                                ? React.createElement(StateDot, { state: 'ongoing' })
                                : selected ? React.createElement(IconCheckOutlineRegular) : null),
                          )
                        })),
                    ),
              ),
              // Right column: providers, with session settings pinned at the bottom.
              React.createElement('div', { className: 'dshms-colSide' },
                React.createElement('div', {
                  className: cx('dshms-groups', 'dshms-providers', 'scrollable'),
                  role: 'menu',
                  'aria-label': t('provider.title'),
                  hidden: groups.length === 0,
                },
                  React.createElement(MenuGroup, { label: t('provider.title') },
                    groups.map(group => {
                      const active = current !== null && current.provider === group.id
                      return React.createElement('button', {
                        type: 'button',
                        role: 'menuitemradio',
                        'aria-checked': providerId === group.id,
                        className: cx('dshms-option', 'dshms-providerRow', providerId === group.id && 'dshms-optionActive'),
                        'data-provider-id': group.id,
                        key: group.id,
                        title: group.name,
                        disabled: busy,
                        onClick: () => { pickProvider(group.id) },
                      },
                        React.createElement('span', { className: 'dshms-optionCopy' },
                          React.createElement('span', { className: 'dshms-modelName' }, group.name),
                          React.createElement('span', { className: 'dshms-providerCount' },
                            t('provider.count', { count: group.models.length }))),
                        providerId === group.id
                          ? React.createElement('span', { className: 'dshms-check' }, React.createElement(IconCheckOutlineRegular))
                          : React.createElement(IconChevronRightOutlineRegular, { className: 'dshms-cellChevron' }),
                      )
                    }),
                  ),
                ),
                React.createElement('div', { className: 'dshms-colBottom' },
                  currentModel && reasoning !== undefined
                    ? React.createElement('button', {
                        type: 'button',
                        role: 'menuitem',
                        'aria-expanded': rightMode === 'effort',
                        className: cx('dshms-cell', rightMode === 'effort' && 'dshms-optionActive'),
                        onClick: pickEffort,
                      },
                        React.createElement('span', { className: 'dshms-cellLabel' }, t('menu.effort')),
                        React.createElement('span', { className: 'dshms-cellValue' }, effortLabel),
                        React.createElement(IconChevronRightOutlineRegular, { className: 'dshms-cellChevron' }),
                      )
                    : null,
                  renderSlot
                    ? renderSlot('conversation.input.model.options', {
                        locked: locked || busy,
                        dismiss: () => { close(); triggerRef.current?.focus() },
                        reportFailure: (message) => { setToast({ seq: ++toastSeq.current, text: message }) },
                      })
                    : null,
                ),
              ),
            ),
          ),
          document.body,
        ) : null,

        toast !== null && React.createElement(Toast, {
          key: toast.seq,
          text: toast.text,
          icon: React.createElement(IconWarningOutlineRegular),
          anchor: rootRef.current?.closest('[data-composer-card]') ?? null,
          onDone: () => { setToast(null) },
        }),
      )
    }

    /**
     * The seat entry's own boundary: a render crash shows the message inline
     * instead of abdicating the shadowed cell back to the shipped picker.
     */
    class PickerBoundary extends Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      componentDidCatch(error, info) {
        try { console.error('[model-selector] picker crashed', error, info) } catch { /* diagnostics only */ }
      }
      render() {
        if (this.state.error) {
          const message = this.state.error && this.state.error.message
            ? this.state.error.message : String(this.state.error)
          return React.createElement('span', {
            title: this.state.error && this.state.error.stack ? this.state.error.stack : message,
            style: {
              display: 'inline-block', maxWidth: 320, overflow: 'hidden',
              textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              color: 'var(--dsw-alias-state-error-primary, #ef4444)', fontSize: 11,
            },
          }, '[model-selector] ' + message)
        }
        return React.createElement(Picker, this.props)
      }
    }

    /* ---------- plugin lifecycle ---------- */
    return {
      inject: ['commandUi', 'locale', 'sessions', 'slots', 'remote', 'remote.session'],
      apply(ctx) {
        try {
          applyBody(ctx)
        } catch (error) {
          try {
            console.error('[model-selector] apply failed', error)
            showFailureBadge('MS-APPLY', error)
          } catch { /* diagnostics only */ }
          throw error
        }
      },
    }

    function applyBody(ctx) {
        const NS = 'model-selector'
        ctx.effect(() => ctx.locale.register(NS, { en: TEXTS.en, zh: TEXTS.zh }), 'model-selector: dictionaries')
        const t = ctx.locale.bind(NS)

        // The picker reuses the official ModelSelect stylesheet (prefixed dshms-).
        ctx.effect(() => {
          if (typeof document === 'undefined') return undefined
          const style = document.createElement('style')
          style.id = 'dsh-model-selector-styles'
          style.textContent = SEAT_CSS
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'model-selector: stylesheet')

        // The shared per-session directory service (`ctx.modelDirectories`).
        ctx.plugin(ModelDirectoryResolver)

        // Entry 1: /model command — the familiar flat provider-grouped picker.
        ctx.inject(['commandUi', 'modelDirectories'], (scope) => {
          try {
            const command = scope.get('commandUi')
            const models = scope.modelDirectories
            const sessions = scope.sessions
            scope.effect(() => command.register({
              name: 'model',
              label: () => t('command.model.label'),
              description: () => t('command.model.description'),
              icon: IconDataOutlineRegular,
              available: session => sessions.subagentAddress(session.sessionId) === undefined,
              ui: {
                kind: 'popupSelect',
                searchMode: 'fuzzy-label',
                searchLabels: () => ({
                  placeholder: t('search.placeholder'),
                  empty: t('empty.models'),
                  noResults: t('search.empty'),
                }),
                options: async (session) => {
                  if (sessions.subagentAddress(session.sessionId) !== undefined) {
                    throw new Error('model selection is unavailable for addressed subagent sessions')
                  }
                  const snapshot = await models.directoryFor(session.sessionId).load()
                  return optionsOf(snapshot, t)
                },
                onSelect: async (option, session) => {
                  if (sessions.subagentAddress(session.sessionId) !== undefined) {
                    throw new Error('model selection is unavailable for addressed subagent sessions')
                  }
                  const directory = models.directoryFor(session.sessionId)
                  const selection = selectionOf(directory.store.getSnapshot(), option.id)
                  if (selection === undefined) {
                    throw new Error('this provider\'s catalog failed to load — pick a model from a loaded group')
                  }
                  const result = await directory.select(selection)
                  if (!result.ok) {
                    if (result.error.code === 'session/writer-held') throw new Error(t('error.sessionInUse'))
                    throw new Error(result.error.code + ': ' + result.error.message)
                  }
                },
              },
            }), 'model-selector: /model command')
          } catch (error) {
            console.error('[model-selector] /model registration failed', error)
            showFailureBadge('MS-CMD', error)
          }
        })

        // Entry 2: /provider command — pick a provider, load its first model.
        ctx.inject(['commandUi', 'modelDirectories'], (scope) => {
          try {
            const command = scope.get('commandUi')
            const models = scope.modelDirectories
            const sessions = scope.sessions
            scope.effect(() => command.register({
              name: 'provider',
              label: () => t('command.provider.label'),
              description: () => t('command.provider.description'),
              icon: IconDataOutlineRegular,
              available: session => sessions.subagentAddress(session.sessionId) === undefined,
              ui: {
                kind: 'popupSelect',
                searchMode: 'fuzzy-label',
                searchLabels: () => ({
                  placeholder: t('search.placeholder'),
                  empty: t('empty.models'),
                  noResults: t('search.empty'),
                }),
                options: async (session) => {
                  const directory = models.directoryFor(session.sessionId)
                  const snapshot = await directory.load()
                  return orderModelProviders(snapshot.groups).map(g => ({
                    id: g.id,
                    label: g.id === 'deepseek-account' ? t('provider.account') : g.name,
                    badge: String(g.models.length),
                    active: snapshot.current !== null && snapshot.current.provider === g.id,
                  }))
                },
                onSelect: async (option, session) => {
                  const directory = models.directoryFor(session.sessionId)
                  const snapshot = directory.store.getSnapshot()
                  const group = snapshot.groups.find(g => g.id === option.id)
                  if (!group || group.models.length === 0) {
                    throw new Error('provider has no available models')
                  }
                  const model = group.models[0]
                  const result = await directory.select({ provider: group.id, model: model.id })
                  if (!result.ok) {
                    throw new Error(result.error.code + ': ' + result.error.message)
                  }
                },
              },
            }), 'model-selector: /provider command')
          } catch (error) {
            console.error('[model-selector] /provider registration failed', error)
            showFailureBadge('MS-CMD', error)
          }
        })

        // Entry 3: composer model seat — two-column cascade picker. The shipped
        // plugin is disabled by this bundle's patch, so the seat AND its
        // label/options children declarations are ours. On a stale page the
        // shipped entry may still own the children — retry without them.
        ctx.inject(['slots', 'modelDirectories'], (scope) => {
          try {
            const models = scope.modelDirectories
            const sessions = scope.sessions
            const seatBase = {
              name: 'conversation.input.model',
              // Lowest priority renders: shadows any same-slot survivor.
              priority: -1,
              locale: NS,
              inject: (sessionId) => {
                const directory = models.directoryFor(sessionId)
                const seatAvailable = sessions.subagentAddress(sessionId) === undefined
                return {
                  available: seatAvailable,
                  directory: directory.store,
                  load: () => {
                    if (seatAvailable) directory.load().catch(() => { /* surfaced on the store */ })
                  },
                  resolveText: text => ctx.locale.resolveText(text),
                  select: selection => seatAvailable
                    ? directory.select(selection)
                    : Promise.resolve(undefined),
                }
              },
            }
            scope.slots.inject('conversation.input.model', () => {
              try {
                return scope.slots.register({
                  ...seatBase,
                  children: {
                    'conversation.input.model.label': { kind: 'single', scope: 'session', inline: true },
                    'conversation.input.model.options': { kind: 'list', scope: 'session' },
                  },
                }, PickerBoundary)
              } catch (error) {
                console.warn('[model-selector] seat children collision, retrying without children', error)
                return scope.slots.register({ ...seatBase }, PickerBoundary)
              }
            })
          } catch (error) {
            console.error('[model-selector] seat registration failed', error)
            showFailureBadge('MS-SEAT', error)
          }
        })
    }
}