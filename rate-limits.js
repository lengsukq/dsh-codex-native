import { usingClient } from './rpc.js'

const FIVE_HOURS = 300
const ONE_WEEK = 10080
const CACHE_FOR_MS = 30_000
const REQUEST_TIMEOUT_MS = 35_000
const RETRY_AFTER_MS = 3_000

export function quotaWindows(response) {
  const snapshot = response?.rateLimits
  const summarize = (minutes) => {
    const window = [snapshot?.primary, snapshot?.secondary].find(
      (item) => item?.windowDurationMins === minutes,
    )
    if (
      !Number.isFinite(window?.usedPercent) ||
      window.usedPercent < 0 ||
      window.usedPercent > 100
    ) return null
    const resetsAt = window.resetsAt
    return {
      remainingPercent: 100 - window.usedPercent,
      resetsAt: Number.isSafeInteger(resetsAt) && resetsAt > 0 && resetsAt <= 8.64e12
        ? resetsAt
        : null,
    }
  }
  return { fiveHours: summarize(FIVE_HOURS), week: summarize(ONE_WEEK) }
}

export function createQuotaReader(read = usingClient, now = Date.now, lifetime) {
  let pending, expiresAt = 0
  return () => {
    if (!pending || now() >= expiresAt) {
      expiresAt = Infinity
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      const signal = lifetime ? AbortSignal.any([timeout, lifetime]) : timeout
      pending = Promise.resolve().then(() => read(
        async (client) => quotaWindows(await client.call('account/rateLimits/read', {})),
        signal,
      )).then((result) => {
        expiresAt = now() + CACHE_FOR_MS
        return result
      }, () => {
        expiresAt = now() + RETRY_AFTER_MS
        return { fiveHours: null, week: null, status: timeout.aborted ? 'timeout' : 'unavailable' }
      })
    }
    return pending
  }
}
