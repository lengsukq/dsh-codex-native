import { catalog, generate, target } from './adapter.js'
export const name = 'dsh-codex-native'
export const inject = ['llm']
export function apply(ctx) {
  return register(ctx)
}
export function register(ctx, hidden = () => [], discover = catalog) {
  let models,
    until = 0
  async function listModels() {
    if (Date.now() >= until) {
      until = Date.now() + 60000
      models = discover().catch((e) => {
        until = 0
        throw e
      })
    }
    return models
  }
  async function resolveModel(provider, id) {
    const m = (await listModels()).find((m) => m.id === id)
    if (!m) throw Error('Model unavailable in Codex CLI: ' + id)
    return m
  }
  const stream = (o) => generate(o, ctx.get('attachments'))
  return ctx.llm.registerAdapter(['codex'], {
    providerInfo: () => ({ id: 'codex', name: 'Codex · ChatGPT' }),
    providerRetryPolicy: () => undefined,
    imageRequestPricing: () => undefined,
    imageRequestTarget: (_p, _m, a) => target(a),
    async listModels() {
      const all = await listModels()
      const excluded = new Set(hidden())
      return all.filter((m) => !excluded.has(m.id))
    },
    resolveModel,
    stream,
    async prepareCall(p, id) {
      return { model: await resolveModel(p, id), stream }
    },
  })
}
