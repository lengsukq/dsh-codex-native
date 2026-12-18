// Harness loads the browser entry with its own React and settings services.
window.__ModuleLoader__.load({
  id: 'dsh-codex-native',
  factory(require) {
    const {
      createElement: h,
      useState,
      useEffect,
      useSyncExternalStore,
    } = require('react')
    const key = 'dsh-codex-native'
    const zh = {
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
      inject: ['slots', 'locale', 'remote', 'remote.models', 'configForms'],
      apply(ctx) {
        const form = ctx.configForms.get(key)
        ctx.effect(() => ctx.locale.register(key, { zh, en }))
        const subscribe = (fn) => form.subscribe(fn)
        const snapshot = () => form.getSnapshot()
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
          function change(ids) {
            setNotice('')
            setDraft({
              ids: [...ids],
              revision: draft?.revision ?? state.revision,
            })
          }
          async function save() {
            if (!draft || locked) return
            setNotice('saving')
            try {
              const ok = await form.mutate(
                [{ op: 'set', path: ['hiddenModels'], value: draft.ids }],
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
