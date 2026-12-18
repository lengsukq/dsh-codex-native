#!/usr/bin/env node
import { usingClient } from './rpc.js'
import { catalog } from './adapter.js'
if (process.argv.includes('--models')) {
  for (const m of await catalog())
    console.log(m.id, m.reasoning.efforts.map((e) => e.id).join(','))
} else {
  const { rateLimits: r } = await usingClient((c) =>
    c.call('account/rateLimits/read', {}),
  )
  for (const w of [r.primary, r.secondary].filter(Boolean))
    console.log(
      w.windowDurationMins +
        ' min · ' +
        w.usedPercent +
        '% used · reset ' +
        (w.resetsAt ? new Date(w.resetsAt * 1000).toLocaleString() : 'unknown'),
    )
  if (!r.primary && !r.secondary) console.log('No quota windows reported')
}
