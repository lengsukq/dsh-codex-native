import z from '@deepseek-ai/schemastery'
import { register } from './index.js'
import { mountCodexQuota } from './quota-remote.js'
export const name = 'dsh-codex-native'
export const inject = ['llm']
export const Config = z.object({
  quickControls: z.boolean().default(false).volatile(),
  hiddenModels: z.array(z.string()).default([]).volatile(),
})
export function apply(ctx, config) {
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
  ctx.inject(['typert'], mountCodexQuota)
  const registration = register(ctx, () => config.hiddenModels.get())
  let last = JSON.stringify(config.hiddenModels.get())
  ctx.on('loader/volatile-update', () => {
    const current = JSON.stringify(config.hiddenModels.get())
    if (current !== last) {
      last = current
      registration.replace(['codex'])
    }
  })
}
