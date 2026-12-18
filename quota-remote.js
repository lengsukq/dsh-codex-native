import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { createQuotaReader } from './rate-limits.js'

class CodexQuotaService extends TypertRemoteService {
  constructor(ctx) {
    super(ctx, 'codexQuota')
    const lifetime = new AbortController()
    ctx.effect(() => () => lifetime.abort())
    this.readQuota = createQuotaReader(undefined, undefined, lifetime.signal)
  }
  read() {
    // Preserve owner-only access even if a remote access policy is extended.
    if (this.ctx.invocation?.peer.principal.kind !== 'owner')
      return { fiveHours: null, week: null }
    return this.readQuota()
  }
}

export function mountCodexQuota(ctx) {
  new CodexQuotaService(ctx)
  ctx.typert.register({
    package: 'dsh-codex-native',
    face: 'host',
    schemas: [],
    invocations: [{
      id: 'dsh-codex-native:codexQuota/read',
      service: 'codexQuota',
      namespace: 'codexQuota',
      method: 'read',
      invocation: { kind: 'direct' },
      parameters: [],
      result: { mode: 'src-json' },
    }],
  })
}
