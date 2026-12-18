#!/usr/bin/env node
import { createInterface } from 'node:readline'
const send = (m) => console.log(JSON.stringify(m))
const mode = process.env.TEST_CASE
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params: p } = JSON.parse(line)
  if (id == null) continue
  if (id === 501) {
    const reply = JSON.parse(line)
    if (reply.error?.code !== -32601 || reply.result) process.exit(2)
    send({
      method: 'turn/completed',
      params: { threadId: 't', turn: { id: 'turn', status: 'completed' } },
    })
    continue
  }
  let result = {}
  if (method === 'account/read')
    result = { account: { type: mode === 'key' ? 'apiKey' : 'chatgpt' } }
  if (method === 'model/list') {
    result = { data: [{
      id: 'gpt-6-luna', model: 'gpt-6-luna', displayName: 'GPT-6-Luna',
      supportedReasoningEfforts: [{ reasoningEffort: 'low', description: 'Low' }],
      defaultReasoningEffort: 'low',
    }] }
  }
  if (method === 'account/rateLimits/read') {
    result = { rateLimits: {
      primary: { windowDurationMins: 300, usedPercent: 18, resetsAt: 1797600000 },
      secondary: mode === 'quota-partial' ? null
        : { windowDurationMins: 10080, usedPercent: 24, resetsAt: 1797800000 },
    } }
  }
  if (method === 'thread/start') {
    if (
      !p.isolatedDynamicTools ||
      !p.ephemeral ||
      p.environments?.length !== 0 ||
      p.selectedCapabilityRoots?.length !== 0 ||
      p.sandbox !== undefined ||
      p.approvalPolicy !== undefined ||
      process.env.OPENAI_API_KEY ||
      process.env.DEEPSEEK_API_KEY
    )
      process.exit(1)
    result = {
      thread: { id: 't' },
      model: p.model,
      modelProvider: 'openai',
      isolatedDynamicTools: mode !== 'unsafe',
    }
    globalThis.tool = p.dynamicTools[0]?.name
  }
  if (
    method === 'turn/start' &&
    mode === 'priority' &&
    (p.effort !== 'low' || p.serviceTierForTurn !== 'priority')
  )
    process.exit(3)
  if (method === 'turn/start') result = { turn: { id: 'turn' } }
  send({ id, result })
  if (method === 'turn/start') {
    const params = { threadId: 't', turnId: 'turn' }
    if (mode === 'error') {
      send({
        method: 'turn/completed',
        params: { ...params, turn: { id: 'turn', status: 'failed' } },
      })
      continue
    }
    if (mode === 'wait') continue
    if (mode === 'approval') {
      send({ id: 501, method: 'item/commandExecution/requestApproval', params })
      continue
    }
    if (mode === 'tool' || mode === 'unknown') {
      for (let i = 0; i < 2; i++)
        send({
          id: 200 + i,
          method: 'item/tool/call',
          params: {
            ...params,
            callId: 'c' + i,
            tool: mode === 'unknown' ? 'unregistered' : globalThis.tool,
            arguments: { x: 7 },
          },
        })
      continue
    }
    for (const delta of ['A', 'B'])
      send({ method: 'item/agentMessage/delta', params: { ...params, delta } })
    send({
      method: 'turn/completed',
      params: { ...params, turn: { id: 'turn', status: 'completed' } },
    })
  }
}
