// Harness loads the browser entry with its own React and settings services.
window.__ModuleLoader__.load({
  id: 'dsh-codex-native',
  factory(require) {
    const {
      createElement: h,
      useState,
      useRef,
      useEffect,
      useSyncExternalStore,
    } = require('react')
    const key = 'dsh-codex-native'
    const zh = {
      quick: '思考强度快捷面板',
      quickDesc: '使用 Codex 时，在输入框旁显示分档滑杆和 Fast 开关。',
      reset: '恢复模型默认值并关闭 Fast',
      speed: 'Fast 优先处理，可能消耗更多额度',
      unsupported: '当前档位不支持 Fast',
      pick: '选择模型',
      effort: '思考强度',
      low: '低',
      medium: '中',
      high: '高',
      xhigh: '超高',
      max: '最大',
      ultra: '极高',
      persistent: '持续',
      minimal: '最低',
      none: '关闭',
      chooseFailed: '切换失败，请重试',
      quota: 'Codex 剩余额度',
      resets: '重置时间',
      quotaMissing: '未返回额度或重置时间',
      quotaLoading: '正在查询 Codex 额度…',
      quotaTimeout: '额度查询超时，点此重试',
      quotaUnavailable: '暂时无法查询额度，点此重试',

      heading: '模型可见性',
      all: '全部显示',
      save: '保存更改',
      saving: '保存中…',
      saved: '已保存',
      cancel: '撤销更改',
      refresh: '刷新',
      shown: '已显示',
      error: '无法加载 Codex 模型，请检查 CLI 登录后刷新。',
      failed: '保存失败，配置可能已变化。请撤销更改后重试。',
      loading: '正在读取模型…',
      locked: '此配置当前不可写。',
      empty: '暂无可用模型。',
    }
    const en = {
      quick: 'Reasoning shortcut',
      quickDesc:
        'Show a slider and Fast toggle next to the composer for Codex models.',
      reset: 'Restore model default and disable Fast',
      speed: 'Fast priority processing may use more quota',
      unsupported: 'Fast unavailable for this level',
      pick: 'Choose model',
      effort: 'Reasoning effort',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      xhigh: 'Extra high',
      max: 'Max',
      ultra: 'Ultra',
      persistent: 'Persistent',
      minimal: 'Minimal',
      none: 'Off',
      chooseFailed: 'Could not change model. Try again.',
      quota: 'Codex remaining quota',
      resets: 'Resets',
      quotaMissing: 'Quota or reset time not reported',
      quotaLoading: 'Checking Codex quota…',
      quotaTimeout: 'Quota lookup timed out. Retry',
      quotaUnavailable: 'Quota lookup unavailable. Retry',

      heading: 'Model visibility',
      all: 'Show all',
      save: 'Save changes',
      saving: 'Saving…',
      saved: 'Saved',
      cancel: 'Undo changes',
      refresh: 'Refresh',
      shown: 'Visible',
      error: 'Could not load models. Check the Codex CLI login and refresh.',
      failed: 'Could not save. Undo changes and try again.',
      loading: 'Loading models…',
      locked: 'This configuration is read-only.',
      empty: 'No models available.',
    }
    const style = `
    .dcx {color:inherit;font-size:14px;padding:12px 0;line-height:1.5}
    .dcx .bar,.dcx .line,.dcx .actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .dcx .bar,.dcx .line{justify-content:space-between}
    .dcx .line{border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);padding:12px 2px;cursor:pointer}
    .dcx .line:last-child{border:none}
    .dcx button{font:inherit;font-size:13px;color:inherit;border:1px solid color-mix(in srgb,currentColor 18%,transparent);padding:5px 12px;border-radius:9px;background:transparent;cursor:pointer}
    .dcx button:hover{background:color-mix(in srgb,currentColor 6%,transparent)}
    .dcx button.primary{background:#2865df;color:white}
    .dcx button:disabled{opacity:.45;cursor:default}
    .dcx button:focus-visible,.dcx input:focus-visible{outline:2px solid #4581fc;outline-offset:3px}
    .dcx small{font-size:12px;opacity:.68}
    .dcx input{appearance:none;width:36px;height:20px;position:relative;border-radius:20px;background:color-mix(in srgb,currentColor 20%,transparent);cursor:pointer;margin:0}
    .dcx input:checked{background:#2865df}
    .dcx input:before{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:white}
    .dcx input:checked:before{left:19px}
    .dcx footer{margin-top:16px;justify-content:flex-end}
  `
    return {
      inject: ['slots', 'locale', 'remote', 'remote.models', 'configForms', 'connection'],
      apply(ctx) {
        const form = ctx.configForms.get(key)
        ctx.effect(() => ctx.locale.register(key, { zh, en }))
        const subscribe = (fn) => form.subscribe(fn)
        const snapshot = () => form.getSnapshot()
        function Shortcut({ t, controller, available }) {
          if (!available) return null
          return h(CodexControls, { t, directory: controller() })
        }
        function CodexControls({ t, directory }) {
          const prefs = useSyncExternalStore(subscribe, snapshot)
          const record = useSyncExternalStore(
            (fn) => directory.store.subscribe(fn),
            () => directory.store.getSnapshot(),
          )
          if (record.current?.provider !== 'codex') return null
          return h(
            'span',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            h(Quota, { t }),
            prefs.value?.quickControls && h(Picker, { t, directory, record }),
          )
        }
        function QuotaRing({ quota }) {
          function ring(radius, window, opacity) {
            const remaining = window?.remainingPercent
            const hasValue = Number.isFinite(remaining)
            const position = { cx: 12, cy: 12, r: radius, pathLength: 100 }
            return h('g', null,
              h('circle', { ...position, opacity: 0.2, strokeDasharray: hasValue ? undefined : '3 5' }),
              hasValue && remaining > 0 && h('circle', {
                ...position,
                opacity,
                strokeLinecap: remaining < 100 ? 'round' : undefined,
                strokeDasharray: remaining < 100 ? remaining + ' 100' : undefined,
                transform: 'rotate(-90 12 12)',
              }),
            )
          }
          return h('svg', {
            width: 22, height: 22, viewBox: '0 0 24 24',
            fill: 'none', stroke: 'currentColor', strokeWidth: 1.9,
            'aria-hidden': true, focusable: false,
          }, ring(9.5, quota?.fiveHours, 1), ring(6, quota?.week, 0.72))
        }
        function Quota({ t }) {
          const [quota, setQuota] = useState(null)
          const [open, setOpen] = useState(false)
          const [loading, setLoading] = useState(true)
          const anchor = useRef(null)
          const panel = useRef(null)
          const currentRequest = useRef(null)
          async function refresh() {
            currentRequest.current?.abort()
            const request = new AbortController()
            currentRequest.current = request
            setLoading(true)
            try {
              const result = await ctx.connection.rpc.call(
                '/api', 'codexQuota/read', { args: {} }, request.signal,
              )
              if (!request.signal.aborted) setQuota(result?.ok ? result.value : { status: 'unavailable' })
            } catch {
              if (!request.signal.aborted) setQuota({ status: 'unavailable' })
            } finally {
              if (!request.signal.aborted) setLoading(false)
            }
          }
          useEffect(() => {
            refresh()
            const timer = setInterval(() => {
              if (document.visibilityState === 'visible') refresh()
            }, 60_000)
            return () => {
              clearInterval(timer)
              currentRequest.current?.abort()
            }
          }, [])
          function toggle() {
            const node = panel.current
            if (node.matches(':popover-open')) {
              node.hidePopover()
              return
            }
            node.showPopover()
            const r = anchor.current.getBoundingClientRect()
            node.style.left = Math.max(8, Math.min(innerWidth - node.offsetWidth - 8, r.left)) + 'px'
            node.style.top = (r.top > node.offsetHeight + 12
              ? r.top - node.offsetHeight - 8
              : r.bottom + 8) + 'px'
            refresh()
          }
          const value = (window) => Number.isFinite(window?.remainingPercent)
            ? Math.round(window.remainingPercent) + '%'
            : '—'
          const row = (label, window) => h(
            'div', { style: { marginTop: 6 } },
            h('strong', null, label + ' ' + value(window)), ' · ',
            window?.resetsAt
              ? t('resets') + ': ' + new Date(window.resetsAt * 1_000).toLocaleString()
              : t('quotaMissing'),
          )
          return h(
            'span', { style: { display: 'inline-flex' } },
            h('style', null, `
              .dcx-quota-trigger {display:inline-grid;place-items:center;width:34px;height:34px;flex:none;color:inherit;background:transparent;border:0;border-radius:50%;padding:0;cursor:pointer}
              .dcx-quota-trigger:hover,.dcx-quota-trigger[aria-expanded=true] {background:color-mix(in srgb,currentColor 8%,transparent)}
              .dcx-quota-trigger:focus-visible {outline:2px solid #2089ff;outline-offset:2px}
              .dcx-quota {position:fixed;inset:auto;margin:0;width:max-content;max-width:calc(100vw - 16px);box-sizing:border-box;border-radius:14px;background:light-dark(white,#252629);color:light-dark(#27282c,#f6f6f7);border:1px solid color-mix(in srgb,currentColor 12%,transparent);box-shadow:0 7px 28px #0002;padding:10px 13px;font-size:13px}
            `),
            h('button', {
              ref: anchor,
              type: 'button',
              className: 'dcx-quota-trigger',
              title: t('quota') + ': 5h ' + value(quota?.fiveHours) + ' · Week ' + value(quota?.week),
              'aria-expanded': open,
              'aria-label': t('quota') + ': 5h ' + value(quota?.fiveHours) + ' · Week ' + value(quota?.week),
              onClick: toggle,
            }, h(QuotaRing, { quota })),
            h('div', {
              ref: panel, className: 'dcx-quota', popover: 'auto', role: 'dialog',
              'aria-label': t('quota'), onToggle: (event) => setOpen(event.newState === 'open'),
              onKeyDown: (event) => { if (event.key !== 'Escape') event.stopPropagation() },
            },
            h('div', { 'aria-live': 'polite', 'aria-busy': loading },
              loading && !quota ? h('div', null, t('quotaLoading')) :
                quota?.status ? h('button', { type: 'button', onClick: refresh, disabled: loading },
                  loading ? t('quotaLoading') : t(quota.status === 'timeout' ? 'quotaTimeout' : 'quotaUnavailable'),
                ) : h('div', null, row('5h', quota?.fiveHours), row('Week', quota?.week)),
            )),
          )
        }
        function Picker({ t, directory, record }) {
          const anchor = useRef(null),
            panel = useRef(null),
            drag = useRef(false)
          const [preview, setPreview] = useState(null)
          const [error, setError] = useState(false)
          const [saving, setSaving] = useState(false)
          const current = record.current
          const models =
            record.groups.find((g) => g.id === 'codex')?.models || []
          const model = models.find((m) => m.id === current?.model)
          const all = model?.reasoning?.efforts || []
          const levels = all.filter((e) => !e.id.endsWith('-fast'))
          const selected =
            current?.reasoningEffort ||
            model?.reasoning?.defaultEffort ||
            levels[0]?.id
          const fast = selected?.endsWith('-fast') || false
          const currentIndex = Math.max(
            0,
            levels.findIndex((e) => e.id === selected?.replace(/-fast$/, '')),
          )
          const index = preview ?? currentIndex
          const level = levels[index] || levels[currentIndex]
          const valid = all.some((e) => e.id === level?.id + '-fast')
          const busy = saving || !!record.pending
          useEffect(() => {
            setPreview(null)
            drag.current = false
          }, [current?.model, current?.reasoningEffort])
          useEffect(() => {
            const node = panel.current
            if (!node) return
            const close = () => {
              if (node.matches(':popover-open')) node.hidePopover()
            }
            window.addEventListener('resize', close)
            return () => window.removeEventListener('resize', close)
          }, [current?.provider, model?.id])
          if (current?.provider !== 'codex' || !level || !model) return null
          const label = (id) =>
            [
              'low',
              'medium',
              'high',
              'xhigh',
              'max',
              'ultra',
              'persistent',
              'minimal',
              'none',
            ].includes(id)
              ? t(id)
              : id
          const percent =
            levels.length === 1 ? 0 : (index * 100) / (levels.length - 1)
          async function select(m, id, rapid) {
            if (busy) return
            setError(false)
            const useFast =
              rapid && m.reasoning?.efforts.some((e) => e.id === id + '-fast')
            const effort = useFast ? id + '-fast' : id
            if (m.id === model.id && selected === effort) {
              setPreview(null)
              return
            }
            setSaving(true)
            try {
              const result = await directory.select({
                provider: 'codex',
                model: m.id,
                reasoningEffort: effort,
              })
              if (!result?.ok) setError(true)
            } catch {
              setError(true)
            } finally {
              setSaving(false)
              setPreview(null)
            }
          }
          function toggle() {
            const node = panel.current
            if (node.matches(':popover-open')) {
              node.hidePopover()
              return
            }
            const r = anchor.current.getBoundingClientRect()
            node.showPopover()
            node.style.left =
              Math.max(
                8,
                Math.min(
                  innerWidth - node.offsetWidth - 8,
                  r.left + r.width / 2 - node.offsetWidth / 2,
                ),
              ) + 'px'
            node.style.top =
              (r.top > node.offsetHeight + 12
                ? r.top - node.offsetHeight - 8
                : r.bottom + 8) + 'px'
          }
          const icon = (path, fill = 'none') =>
            h(
              'svg',
              {
                viewBox: '0 0 24 24',
                width: 16,
                height: 16,
                stroke: 'currentColor',
                fill,
                strokeWidth: 1.7,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                'aria-hidden': true,
              },
              h('path', { d: path }),
            )
          const bolt = icon(
            'M13.5 2 4 13h7l-1 9 10-12h-7z',
            fast ? 'currentColor' : 'none',
          )
          const knob = h('input', {
            type: 'range',
            min: 0,
            max: levels.length - 1,
            value: index,
            step: 1,
            disabled: busy || levels.length === 1,
            'aria-label': t('effort'),
            'aria-valuetext': label(level.id),
            onPointerDown: (e) => {
              drag.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
            },
            onChange: (e) => {
              const n = Number(e.target.value)
              setPreview(n)
              if (!drag.current) select(model, levels[n].id, fast)
            },
            onPointerUp: (e) => {
              drag.current = false
              select(model, levels[Number(e.currentTarget.value)].id, fast)
            },
            onPointerCancel: () => {
              drag.current = false
              setPreview(null)
            },
            onLostPointerCapture: () => {
              if (drag.current) {
                drag.current = false
                setPreview(null)
              }
            },
            onKeyDown: (e) => e.stopPropagation(),
          })
          return h(
            'span',
            { style: { display: 'inline-flex' } },
            h(
              'style',
              null,
              `
 .dcq-trigger,.dcq button{color:inherit;background:transparent;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;cursor:pointer;padding:6px}
 .dcq-trigger:hover,.dcq button:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
 .dcq-trigger[data-fast=true],.dcq [aria-pressed=true]{color:#1285fc}
 .dcq-trigger:focus-visible,.dcq :focus-visible{outline:2px solid #2089ff;outline-offset:2px}
 .dcq{position:fixed;inset:auto;margin:0;width:min(256px,calc(100vw - 16px));box-sizing:border-box;border-radius:17px;background:light-dark(white,#252629);color:light-dark(#27282c,#f6f6f7);border:1px solid color-mix(in srgb,currentColor 9%,transparent);box-shadow:0 7px 28px #0002;padding:9px 12px 12px;font-size:13px;overflow:visible}
 .dcq header{display:grid;grid-template-columns:28px 1fr 28px;text-align:center;align-items:start;gap:4px}
 .dcq button{opacity:.65}.dcq button[aria-pressed=true]{opacity:1}.dcq :disabled{opacity:.4;cursor:default}
 .dcq strong{display:block;color:light-dark(#065dd5,#71b5ff);font-size:14px;line-height:21px}
 .dcq select{appearance:none;position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}
 .dcq .model{position:relative;display:block;color:inherit;opacity:.74;font-size:12px;line-height:18px}
 .dcq .model:focus-within{outline:1px solid #2089ff;border-radius:5px}
 .dcq .rail{height:26px;position:relative;display:flex;align-items:center;margin:12px 0 1px}
 .dcq .rail i{position:absolute;height:23px;border-radius:18px;inset:2px 0 1px;pointer-events:none}
 .dcq .rail b{position:absolute;width:4px;height:4px;border-radius:50%;top:11px;pointer-events:none}
 .dcq input{appearance:none;position:absolute;inset:0;margin:0;width:100%;height:26px;background:transparent;cursor:pointer;touch-action:pan-y}
 .dcq input::-webkit-slider-thumb{appearance:none;width:26px;height:26px;border:1px solid #0001;background:white;box-shadow:0 1px 4px #0002;border-radius:50%}
 .dcq input::-moz-range-thumb{width:25px;height:25px;background:white;border:1px solid #0001;border-radius:50%}
 `,
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dcq-trigger',
                ref: anchor,
                title: t('quick'),
                'aria-label': t('quick'),
                'data-fast': fast,
                onClick: toggle,
              },
              fast
                ? bolt
                : icon(
                    'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
                  ),
            ),
            h(
              'div',
              {
                className: 'dcq',
                ref: panel,
                popover: 'auto',
                role: 'dialog',
                'aria-label': t('quick'),
                onKeyDown: (e) => e.stopPropagation(),
              },
              h(
                'header',
                null,
                h(
                  'button',
                  {
                    type: 'button',
                    title: t(valid ? 'speed' : 'unsupported'),
                    'aria-label': 'Fast',
                    'aria-pressed': fast,
                    disabled: busy || !valid,
                    onClick: () => select(model, level.id, !fast),
                  },
                  bolt,
                ),
                h(
                  'div',
                  null,
                  h(
                    'strong',
                    { 'aria-live': 'polite' },
                    label(level.id) + (fast ? ' · Fast' : ''),
                  ),
                  h(
                    'label',
                    { className: 'model' },
                    model.name + ' ›',
                    h(
                      'select',
                      {
                        value: model.id,
                        'aria-label': t('pick'),
                        disabled: busy,
                        onChange: (e) => {
                          const m = models.find((m) => m.id === e.target.value)
                          if (m)
                            select(
                              m,
                              m.reasoning?.efforts.some(
                                (x) => x.id === level.id,
                              )
                                ? level.id
                                : m.reasoning?.defaultEffort,
                              fast,
                            )
                        },
                      },
                      ...models.map((m) =>
                        h('option', { key: m.id, value: m.id }, m.name),
                      ),
                    ),
                  ),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    title: t('reset'),
                    'aria-label': t('reset'),
                    disabled: busy,
                    onClick: () =>
                      select(
                        model,
                        model.reasoning.defaultEffort || levels[0].id,
                        false,
                      ),
                  },
                  icon('M4 10a8 8 0 1 1 1 7M4 4v6h6'),
                ),
              ),
              h(
                'div',
                { className: 'rail' },
                h('i', {
                  style: {
                    background:
                      'linear-gradient(to right,#0789ff ' +
                      percent +
                      '%,color-mix(in srgb,currentColor 10%,transparent) ' +
                      percent +
                      '%)',
                  },
                }),
                h(
                  'div',
                  { style: { position: 'absolute', inset: '0 13px' } },
                  ...levels.map((e, i) =>
                    h('b', {
                      key: e.id,
                      style: {
                        left:
                          'calc(' +
                          (i * 100) / Math.max(1, levels.length - 1) +
                          '% - 2px)',
                        background: i < index ? '#ffffff70' : '#92929790',
                      },
                    }),
                  ),
                ),
                knob,
              ),
              error && h('small', { role: 'alert' }, t('chooseFailed')),
            ),
          )
        }
        ctx.inject(['modelDirectories', 'sessions'], (scope) => {
          scope.effect(() =>
            scope.slots.inject('conversation.input.right', () =>
              scope.slots.register(
                {
                  name: 'conversation.input.right',
                  id: key,
                  locale: key,
                  order: 5,
                  inject: (sessionId) => ({
                    controller: () =>
                      scope.modelDirectories.directoryFor(sessionId),
                    available:
                      !scope.sessions.subagentAddress(sessionId) ||
                      scope.sessions.subagentAddress(sessionId)?.mode ===
                        'continuable',
                  }),
                },
                Shortcut,
              ),
            ),
          )
        })

        function Panel({ t, view }) {
          const state = useSyncExternalStore(subscribe, snapshot)
          const [models, setModels] = useState([])
          const [draft, setDraft] = useState(null)
          const [version, refresh] = useState(0)
          const [status, setStatus] = useState('loading')
          const [notice, setNotice] = useState('')
          useEffect(() => {
            let active = true
            setStatus('loading')
            ctx.remote.models
              .catalog()
              .then((r) => {
                if (!active) return
                if (
                  !r.ok ||
                  r.value.failures.some((f) => f.provider === 'codex')
                )
                  throw Error()
                const group = r.value.groups.find((g) => g.id === 'codex')
                setModels(group?.models || [])
                setStatus('')
              })
              .catch(() => {
                if (active) setStatus('error')
              })
            return () => {
              active = false
            }
          }, [version])
          if (view === 'summary') return t('heading')
          const saved = state.value?.hiddenModels || []
          const hidden = new Set(draft?.ids || saved)
          const rows = new Map(models.map((m) => [m.id, m.name]))
          for (const id of saved)
            if (!rows.has(id))
              rows.set(
                id,
                id
                  .replace(/^gpt-/, 'GPT-')
                  .replace(/-([a-z])/g, (_, c) => '-' + c.toUpperCase()),
              )
          const busy = notice === 'saving'
          const locked = !state.writable || busy || state.status !== 'ready'
          const quick = draft?.quick ?? state.value?.quickControls ?? false
          function change(ids, enabled = quick) {
            setNotice('')
            setDraft({
              ids: [...ids],
              quick: enabled,
              revision: draft?.revision ?? state.revision,
            })
          }
          async function save() {
            if (!draft || locked) return
            setNotice('saving')
            try {
              const ok = await form.mutate(
                [
                  { op: 'set', path: ['hiddenModels'], value: draft.ids },
                  { op: 'set', path: ['quickControls'], value: draft.quick },
                ],
                draft.revision,
              )
              if (!ok) throw Error()
              setNotice('saved')
              setDraft(null)
              refresh((n) => n + 1)
            } catch {
              setNotice('failed')
            }
          }
          const button = (label, onClick, disabled, cls = '') =>
            h(
              'button',
              { type: 'button', onClick, disabled, className: cls },
              t(label),
            )
          return h(
            'section',
            { className: 'dcx', 'aria-label': t('heading') },
            h('style', null, style),
            h(
              'label',
              { className: 'line', style: { marginBottom: 16 } },
              h(
                'span',
                { style: { flex: 1 } },
                h('strong', null, t('quick')),
                h('div', null, h('small', null, t('quickDesc'))),
              ),
              h('input', {
                type: 'checkbox',
                role: 'switch',
                'aria-label': t('quick'),
                disabled: locked,
                checked: quick,
                onChange: (e) => change(hidden, e.target.checked),
              }),
            ),
            h(
              'div',
              { className: 'bar' },
              h(
                'div',
                { className: 'actions' },
                h('strong', null, t('heading')),
                h(
                  'small',
                  null,
                  t('shown') +
                    ' ' +
                    (rows.size - hidden.size) +
                    ' / ' +
                    rows.size,
                ),
              ),
              h(
                'div',
                { className: 'actions' },
                button(
                  'refresh',
                  () => refresh((n) => n + 1),
                  busy || status === 'loading',
                ),
                button('all', () => change([]), locked || !hidden.size),
              ),
            ),
            status && h('p', { role: 'status' }, t(status)),
            !status && !rows.size && h('p', null, t('empty')),
            h(
              'div',
              null,
              ...Array.from(
                [...rows].sort(([a], [b]) =>
                  b.localeCompare(a, 'en', { numeric: true }),
                ),
                ([id, name]) =>
                  h(
                    'label',
                    { className: 'line', key: id },
                    h(
                      'span',
                      null,
                      h('div', null, name),
                      id !== name && h('small', null, id),
                    ),
                    h('input', {
                      type: 'checkbox',
                      role: 'switch',
                      'aria-label': id,
                      checked: !hidden.has(id),
                      disabled: locked,
                      onChange: (e) => {
                        if (e.target.checked) hidden.delete(id)
                        else hidden.add(id)
                        change(hidden)
                      },
                    }),
                  ),
              ),
            ),
            h(
              'footer',
              { className: 'actions' },
              notice && h('span', { role: 'status' }, t(notice)),
              !state.writable &&
                state.status === 'ready' &&
                h('small', null, t('locked')),
              button(
                'cancel',
                () => {
                  setDraft(null)
                  setNotice('')
                },
                busy || !draft,
              ),
              button('save', save, locked || !draft, 'primary'),
            ),
          )
        }
        ctx.effect(() =>
          ctx.slots.inject('plugins.bundle.config', () =>
            ctx.slots.register(
              { name: 'plugins.bundle.config', key, locale: key },
              Panel,
            ),
          ),
        )
      },
    }
  },
})
