import test from 'node:test'
import assert from 'node:assert/strict'
import { createQuotaReader, quotaWindows } from '../rate-limits.js'

test('classifies by exact duration and strips fields outside the public summary', () => {
  assert.deepEqual(quotaWindows({
    rateLimits: {
      primary: { windowDurationMins: 10080, usedPercent: 23, resetsAt: 1234 },
      secondary: { windowDurationMins: 300, usedPercent: 100, resetsAt: 5678 },
      credits: { balance: 900 },
    },
    account: { email: 'private' },
  }), {
    fiveHours: { remainingPercent: 0, resetsAt: 5678 },
    week: { remainingPercent: 77, resetsAt: 1234 },
  })
})

test('missing and malformed windows do not become 0%', () => {
  assert.deepEqual(quotaWindows({ rateLimits: {
    primary: { windowDurationMins: 300, usedPercent: null, resetsAt: 1234 },
    secondary: { windowDurationMins: 9999, usedPercent: 100, resetsAt: 1234 },
  } }), { fiveHours: null, week: null })
  assert.deepEqual(quotaWindows({ rateLimits: {
    primary: { windowDurationMins: 300, usedPercent: 12, resetsAt: 'invalid' },
  } }), { fiveHours: { remainingPercent: 88, resetsAt: null }, week: null })
})

test('only asks for the official method, coalesces requests, and discards an expired result', async () => {
  let now = 0, calls = 0
  const read = createQuotaReader((fn, signal) => {
    assert.equal(signal.aborted, false)
    calls++
    return fn({ call(method, params) {
      assert.equal(method, 'account/rateLimits/read')
      assert.deepEqual(params, {})
      if (calls > 1) throw Error('private server error')
      return { rateLimits: { primary: { windowDurationMins: 300, usedPercent: 1 } } }
    } })
  }, () => now)
  assert.equal(read(), read())
  assert.deepEqual(await read(), { fiveHours: { remainingPercent: 99, resetsAt: null }, week: null })
  now = 29999
  await read()
  assert.equal(calls, 1)
  now++
  assert.deepEqual(await read(), { fiveHours: null, week: null, status: 'unavailable' })
  assert.equal(calls, 2)
  now += 2999
  await read()
  assert.equal(calls, 2)
  now++
  await read()
  assert.equal(calls, 3)
})
