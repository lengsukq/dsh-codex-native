import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { resolve, isAbsolute } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { Readable } from 'node:stream'

export class Client {
  pending = new Map()
  seq = 0
  events = new Readable({ objectMode: true, read() {} })
  constructor(signal) {
    signal?.throwIfAborted()
    const bin = process.env.DSH_CODEX_BIN || 'codex'
    if (bin !== 'codex' && !isAbsolute(bin))
      throw Error('DSH_CODEX_BIN requires an absolute path')
    const cwd = (this.cwd = mkdtempSync(resolve(tmpdir(), 'dsh-codex-')))
    const env = { ...process.env }
    for (const k of Object.keys(env)) {
      if (
        /(_API_KEY|_TOKEN|_PASSWORD|_SECRET)$/.test(k) ||
        [
          'OPENAI_BASE_URL',
          'CODEX_THREAD_ID',
          'NODE_OPTIONS',
          'NODE_PATH',
        ].includes(k)
      )
        delete env[k]
    }
    const p = (this.proc = spawn(
      bin,
      [
        'app-server',
        '--stdio',
        '-c',
        'model_provider="openai"',
        '-c',
        'web_search="disabled"',
      ],
      { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] },
    ))
    const abort = () => this.close(signal.reason)
    signal?.addEventListener('abort', abort, { once: true })
    p.once('close', () => {
      signal?.removeEventListener('abort', abort)
      clearTimeout(this.killTimer)
      this.close(Error('Codex app-server exited'))
      rmSync(cwd, { recursive: true, force: true })
    })
    p.on('error', () => this.close(Error('Unable to start Codex CLI')))
    p.stdin.on('error', () => this.close(Error('Codex pipe closed')))
    this.events.on('error', () => {})
    createInterface({ input: p.stdout }).on('line', (line) => {
      if (this.closed) return
      let msg
      try {
        msg = JSON.parse(line)
      } catch {
        return this.close(Error('Invalid Codex RPC'))
      }
      if (msg.method) {
        if (msg.id != null && msg.method !== 'item/tool/call') {
          this.send({
            id: msg.id,
            error: { code: -32601, message: 'Denied by Harness' },
          })
          return
        }
        if (
          msg.method === 'item/tool/call' ||
          msg.method === 'turn/completed' ||
          msg.method === 'thread/tokenUsage/updated' ||
          msg.method === 'item/agentMessage/delta' ||
          msg.method === 'item/reasoning/summaryTextDelta'
        )
          this.events.push(msg)
      } else this.pending.get(msg.id)?.(msg)
    })
  }
  send(body) {
    this.proc.stdin.write(JSON.stringify(body) + '\n')
  }
  call(method, params) {
    if (this.closed) throw this.closed
    const id = ++this.seq
    return new Promise((ok, fail) => {
      const timer = setTimeout(
        () => this.close(Error(method + ' timed out')),
        45000,
      )
      this.pending.set(id, ({ result, error }) => {
        clearTimeout(timer)
        this.pending.delete(id)
        if (error)
          fail(
            error instanceof Error
              ? error
              : Error(method + ' failed (' + error.code + ')'),
          )
        else ok(result)
      })
      this.send({ method, params, id })
    })
  }
  async init() {
    await this.call('initialize', {
      clientInfo: { name: 'dsh_codex', version: '0.3.0' },
      capabilities: { experimentalApi: true },
    })
    this.send({ method: 'initialized' })
    const { account } = await this.call('account/read', { refreshToken: false })
    if (account?.type !== 'chatgpt')
      throw Error('Codex CLI needs a ChatGPT login')
  }
  close(error = Error('Codex closed')) {
    if (this.closed) return
    this.closed = error
    for (const done of this.pending.values()) done({ error })
    this.events.destroy(error)
    this.proc.stdin.end()
    if (this.proc.exitCode === null && !this.proc.signalCode) {
      this.proc.kill()
      this.killTimer = setTimeout(() => this.proc.kill('SIGKILL'), 1500).unref()
    }
  }
}
export async function usingClient(fn, signal) {
  const c = new Client(signal)
  try {
    await c.init()
    return await fn(c)
  } finally {
    c.close()
  }
}
