import { Client, usingClient } from './rpc.js'
import { createHash } from 'node:crypto'

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Optional public model metadata. Account availability always comes from model/list.
async function contexts() {
  const windows = new Map()
  try {
    const home = process.env.CODEX_HOME || join(homedir(), '.codex')
    const data = JSON.parse(
      await readFile(join(home, 'models_cache.json'), 'utf8'),
    )
    for (const m of data.models) {
      const limit = Math.floor(
        (m.context_window * (m.effective_context_window_percent ?? 100)) / 100,
      )
      if (Number.isSafeInteger(limit) && limit > 0)
        windows.set(m.slug, { contextWindow: limit })
    }
  } catch {
    /* Cache absent or incompatible. Let Harness choose its fallback. */
  }
  return windows
}
// Harness persists one effort id per session. Keep Fast paired with that selection.
export function reasoningOptions(m) {
  const base = m.supportedReasoningEfforts.map((e) => ({
    id: e.reasoningEffort,
    name: e.reasoningEffort,
    description: e.description,
  }))
  const fast =
    m.serviceTiers?.some((t) => t.id === 'priority') ??
    m.additionalSpeedTiers?.includes('fast')
  return {
    defaultEffort: m.defaultReasoningEffort,
    efforts: fast
      ? [
          ...base,
          ...base.map((e) => ({
            ...e,
            id: e.id + '-fast',
            name: e.name + ' · Fast',
          })),
        ]
      : base,
  }
}
export function turnOptions(effort) {
  const fast = effort?.endsWith('-fast')
  return {
    effort: fast ? effort.slice(0, -5) : effort,
    serviceTierForTurn: fast ? 'priority' : 'default',
  }
}
export async function catalog(signal) {
  return usingClient(async (c) => {
    const models = [],
      windows = await contexts()
    let cursor
    do {
      const page = await c.call('model/list', { cursor, includeHidden: false })
      for (const m of page.data.filter((x) => !x.hidden)) {
        models.push({
          provider: 'codex',
          id: m.model,
          context: windows.get(m.model),
          name: m.displayName,
          description: m.description,
          inputModalities: m.inputModalities.filter((x) =>
            ['text', 'image'].includes(x),
          ),
          reasoning: reasoningOptions(m),
        })
      }
      cursor = page.nextCursor
    } while (cursor)
    return models
  }, signal)
}
const alias = (name) =>
  'dsh_' +
  name.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 42) +
  '_' +
  createHash('sha256').update(name).digest('hex').slice(0, 12)
export const target = (a) => ({
  width: a.width,
  height: a.height,
  maxImageBytes: a.bytes,
  imageTargetBytes: a.bytes,
})
export async function project(options, attachments) {
  const history = [],
    input = []
  for (const [i, m] of options.messages.entries()) {
    const last = i === options.messages.length - 1 && m.role === 'user'
    const content = []
    for (const b of m.content) {
      if (b.type === 'text' && b.text) {
        if (last) input.push({ type: 'text', text: b.text })
        else
          content.push({
            type: m.role === 'assistant' ? 'output_text' : 'input_text',
            text: b.text,
          })
      } else if (b.type === 'image' && !b.offloaded) {
        const img = await attachments.readImageRequest(
          b.attachment,
          target(b.attachment),
          options.signal,
        )
        if (!/^image\/(png|jpeg|webp|gif)$/.test(img.mediaType))
          throw Error('Unsupported image type')
        const url =
          'data:' +
          img.mediaType +
          ';base64,' +
          Buffer.from(img.data).toString('base64')
        if (last) input.push({ type: 'image', url })
        else content.push({ type: 'input_image', image_url: url })
      } else if (b.type === 'tool-call') {
        if (content.length)
          history.push({
            type: 'message',
            role: m.role,
            content: content.splice(0),
          })
        history.push({
          type: 'function_call',
          call_id: b.id,
          name: alias(b.name),
          arguments: b.arguments,
        })
      } else if (b.type === 'file' || b.offloaded) {
        const text =
          '[Harness attachment: ' +
          (b.attachment.name || b.attachment.attachmentId) +
          ']'
        if (last) input.push({ type: 'text', text })
        else content.push({ type: 'input_text', text })
      }
    }
    if (m.role === 'tool' && m.isError)
      content.unshift({ type: 'input_text', text: 'Tool failed:' })
    if (m.role === 'tool')
      history.push({
        type: 'function_call_output',
        call_id: m.toolCallId,
        output: content.length ? content : '',
      })
    else if (content.length)
      history.push({ type: 'message', role: m.role, content })
  }
  if (!input.length)
    input.push({
      type: 'text',
      text: 'Continue the current task using the preceding conversation and tool results.',
    })
  return { history, input }
}

export async function* generate(o, attachments) {
  const { history, input } = await project(o, attachments)
  const tools = new Map((o.tools || []).map((t) => [alias(t.name), t]))
  const c = new Client(o.signal)
  let index = 0,
    block
  function* flush() {
    if (block) yield { type: 'block-end', index: index++, block }
    block = null
  }
  let timer
  const reset = () => {
    clearTimeout(timer)
    timer = setTimeout(() => c.close(Error('Codex idle timeout')), 300000)
  }
  try {
    await c.init()
    const s = await c.call('thread/start', {
      ephemeral: true,
      isolatedDynamicTools: true,
      environments: [],
      selectedCapabilityRoots: [],
      model: o.model,
      allowProviderModelFallback: false,
      baseInstructions: o.system || 'You are a helpful assistant.',
      developerInstructions:
        'Use only the supplied Harness functions. Function names have a dsh_ prefix and a hash suffix. Follow the original tool descriptions.',
      dynamicTools: [...tools].map(([name, t]) => ({
        name,
        type: 'function',
        description: t.name + ': ' + t.description,
        inputSchema: t.parameters,
      })),
    })
    if (
      s.isolatedDynamicTools !== true ||
      s.modelProvider !== 'openai' ||
      s.model !== o.model
    )
      throw Error('Codex isolation or model mismatch')
    const threadId = s.thread.id
    if (history.length)
      await c.call('thread/inject_items', { threadId, items: history })
    const { turn } = await c.call('turn/start', {
      threadId,
      input,
      ...turnOptions(o.reasoningEffort),
    })
    reset()
    for await (const { method, params: p } of c.events) {
      o.signal?.throwIfAborted()
      if (p.threadId !== threadId || (p.turnId && p.turnId !== turn.id))
        continue
      reset()
      if (
        method === 'item/agentMessage/delta' ||
        method === 'item/reasoning/summaryTextDelta'
      ) {
        const type = method.includes('reasoning') ? 'reasoning' : 'text'
        if (block?.type !== type) {
          yield* flush()
          block = { type, text: '' }
          yield { type: 'block-start', index, blockType: type }
        }
        block.text += p.delta
        yield { type: type + '-delta', index, text: p.delta }
      } else if (method === 'item/tool/call') {
        const t = tools.get(p.tool)
        if (!t || !p.callId) throw Error('Unknown Codex tool')
        c.close()
        yield* flush()
        const args = JSON.stringify(p.arguments)
        yield { type: 'block-start', index, blockType: 'tool-call' }
        yield {
          type: 'tool-call-delta',
          index,
          id: p.callId,
          name: t.name,
          argumentsDelta: args,
        }
        yield {
          type: 'block-end',
          index,
          block: {
            type: 'tool-call',
            id: p.callId,
            name: t.name,
            arguments: args,
          },
        }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
        return
      } else if (method === 'thread/tokenUsage/updated') {
        const u = p.tokenUsage.last
        yield {
          type: 'usage',
          usage: {
            inputTokens: u.inputTokens,
            outputTokens: u.outputTokens,
            totalTokens: u.totalTokens,
            cacheReadTokens: u.cachedInputTokens,
            reasoningTokens: u.reasoningOutputTokens,
          },
        }
      } else if (method === 'turn/completed' && p.turn.id === turn.id) {
        if (p.turn.status !== 'completed')
          throw Error('Codex turn ' + p.turn.status)
        yield* flush()
        yield { type: 'finish', reason: { kind: 'stop' } }
        return
      }
    }
    throw Error('Codex stream interrupted')
  } finally {
    clearTimeout(timer)
    c.close()
  }
}
