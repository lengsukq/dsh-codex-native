import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { generate, project } from '../adapter.js'
import { apply } from '../index.js'
process.env.DSH_CODEX_BIN = fileURLToPath(
  new URL('../fixtures/fake.mjs', import.meta.url),
)
process.env.OPENAI_API_KEY = 'mock'
process.env.DEEPSEEK_API_KEY = 'mock'
const options = {
  model: 'gpt-6-luna',
  tools: [{ name: 'mcp__a.b', parameters: { type: 'object' } }],
  messages: [{ role: 'user', content: [{ type: 'text', text: 'ask' }] }],
}
function run(mode, signal) {
  process.env.TEST_CASE = mode
  return Array.fromAsync(generate({ ...options, signal }))
}
test('route registration', () => {
  apply({
    llm: {
      registerAdapter(names, a) {
        assert.deepEqual(names, ['codex'])
        assert.equal(a.providerInfo().id, 'codex')
      },
    },
  })
})
test('stream order and complete text', async () => {
  const a = await run('text')
  assert.deepEqual(
    a.map((i) => i.type),
    ['block-start', 'text-delta', 'text-delta', 'block-end', 'finish'],
  )
  assert.equal(a.at(-2).block.text, 'AB')
})
test('one handoff, reversible MCP name', async () => {
  const a = await run('tool')
  assert.equal(a.filter((i) => i.type === 'tool-call-delta').length, 1)
  assert.equal(a.at(-2).block.name, 'mcp__a.b')
  assert.equal(a.at(-1).reason.kind, 'tool-calls')
})
for (const [mode, re] of [
  ['unsafe', /isolation/],
  ['unknown', /Unknown/],
  ['key', /ChatGPT/],
  ['error', /failed/],
]) {
  test('fail closed: ' + mode, () => assert.rejects(run(mode), re))
}
test('cancel pending turn', async () => {
  const ac = new AbortController()
  setTimeout(() => ac.abort(), 200)
  await assert.rejects(run('wait', ac.signal), { name: 'AbortError' })
})
test('history preserves output and drops private reasoning', async () => {
  const { history } = await project({
    messages: [
      {
        role: 'assistant',
        content: [
          { type: 'reasoning', text: 'secret' },
          { type: 'tool-call', name: 'read', id: 'a', arguments: '{}' },
        ],
      },
      {
        role: 'tool',
        toolCallId: 'a',
        content: [{ type: 'text', text: 'hello' }],
      },
    ],
  })
  assert.deepEqual(
    history.map((x) => x.call_id),
    ['a', 'a'],
  )
  assert.ok(!JSON.stringify(history).includes('secret'))
  assert.equal(history[1].output[0].text, 'hello')
})
test('image uses host attachment bytes', async () => {
  const { input } = await project(
    {
      messages: [
        { role: 'user', content: [{ type: 'image', attachment: {} }] },
      ],
    },
    {
      readImageRequest: async () => ({
        mediaType: 'image/png',
        data: Buffer.from('abc'),
      }),
    },
  )
  assert.equal(input[0].url, 'data:image/png;base64,YWJj')
})

test('visibility filters discovery only and allows new models', async () => {
  const { register } = await import('../index.js')
  let adapter
  let excluded = ['luna', 'unknown']
  const models = [{ id: 'luna' }, { id: 'new' }]
  register(
    {
      llm: {
        registerAdapter(_, a) {
          adapter = a
        },
      },
    },
    () => excluded,
    async () => models,
  )
  assert.deepEqual(await adapter.listModels(), [models[1]])
  assert.equal((await adapter.resolveModel('codex', 'luna')).id, 'luna')
  excluded = ['luna', 'new']
  assert.deepEqual(await adapter.listModels(), [])
  excluded = []
  assert.deepEqual(await adapter.listModels(), models)
  await assert.rejects(adapter.resolveModel('codex', 'unknown'), /unavailable/)
})

test('unexpected CLI execution approval fails closed', async () => {
  const chunks = await run('approval')
  assert.deepEqual(chunks, [{ type: 'finish', reason: { kind: 'stop' } }])
})

test('offer priority only where the CLI advertises it', async () => {
  const { reasoningOptions } = await import('../adapter.js')
  const m = {
    defaultReasoningEffort: 'medium',
    supportedReasoningEfforts: [
      { reasoningEffort: 'low' },
      { reasoningEffort: 'medium' },
    ],
  }
  const ids = (m) => reasoningOptions(m).efforts.map((x) => x.id)
  assert.deepEqual(ids(m), ['low', 'medium'])
  assert.deepEqual(ids({ ...m, serviceTiers: [{ id: 'priority' }] }), [
    'low',
    'medium',
    'low-fast',
    'medium-fast',
  ])
  assert.deepEqual(ids({ ...m, serviceTiers: [{ id: 'other' }] }), [
    'low',
    'medium',
  ])
  assert.equal(
    reasoningOptions({ ...m, additionalSpeedTiers: ['fast'] }).defaultEffort,
    'medium',
  )
})
test('Fast and standard speed use explicit turn-local service tiers', async () => {
  const { turnOptions } = await import('../adapter.js')
  assert.deepEqual(turnOptions('high-fast'), {
    effort: 'high',
    serviceTierForTurn: 'priority',
  })
  assert.deepEqual(turnOptions('medium'), {
    effort: 'medium',
    serviceTierForTurn: 'default',
  })
  assert.equal(turnOptions().serviceTierForTurn, 'default')
})
test('send Fast and its normal reasoning id together over stdio', async () => {
  process.env.TEST_CASE = 'priority'
  const chunks = await Array.fromAsync(
    generate({ ...options, reasoningEffort: 'low-fast' }),
  )
  assert.equal(chunks.at(-1).reason.kind, 'stop')
})
