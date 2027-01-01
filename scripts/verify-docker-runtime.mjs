// Exercise the embedded frontend and DSH from the exact Linux executable shipped
// in the image. This stage has loopback only. It never sends a model prompt.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const bin = '/app/alx'
const version = readFileSync('/tmp/expected-version', 'utf8').trim()
const actual = execFileSync(bin, ['--version'], { encoding: 'utf8' }).trim()
assert.equal(actual.replace(/^v/, ''), version.replace(/^v/, ''), 'ALemonX 版本与构建版本不一致')

const workspace = '/tmp/alx-verify'
const root = workspace + '/bots/check'
const secret = workspace + '/fixture'
mkdirSync(root, { recursive: true })
mkdirSync(root + '/local', { recursive: true })
writeFileSync(root + '/local/package.json', '{"name":"local","version":"1.0.0"}')
writeFileSync(root + '/package.json', JSON.stringify({
  name: 'alx-runtime-check',
  packageManager: 'npm@10.9.9',
  scripts: { app: 'node index.js' },
  dependencies: { local: 'file:./local' }
}))
writeFileSync(root + '/index.js', 'console.log(process.versions.bun || "node")')
writeFileSync(secret, 'initialization-only-not-a-real-key', { mode: 0o600 })
const base = 'http://127.0.0.1:17390'
const api = '/api/v1/dsh/runtimes/' + Buffer.from(root).toString('base64url')
async function request(path, body, prefix = api) {
  const response = await fetch(base + prefix + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000)
  })
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status + ' ' + (await response.text()).slice(0, 200))
  return response.json()
}

// The verification stage runs without a network. Exercise the real switch
// endpoint and launch the resulting app script with the packaged runtime.
async function checkBunSwitch() {
  const endpoint = '/api/v1/robot/runtime/switch'
  const plan = await request('?root=' + encodeURIComponent(root) + '&target=bun', undefined, endpoint)
  assert.deepEqual(plan.blocked, [])
  const result = await request('', { root, target: 'bun', revision: plan.revision }, endpoint)
  assert.equal(result.runtime, 'bun')
  const version = execFileSync('bun', ['run', 'app'], { cwd: root, encoding: 'utf8' }).trim()
  assert.equal(version, plan.version)
}

async function check(session) {
  const child = spawn(bin, ['--host', '127.0.0.1', '--port', '17390', '--redis-off'], {
    env: { ...process.env, ALX_WORKSPACE: workspace, ALX_DSH_SECRET_FILE: secret, ALX_CONTAINER: '1' },
    stdio: ['ignore', 'ignore', 'inherit']
  })
  const exited = once(child, 'exit')
  try {
    const end = Date.now() + 90000
    for (;;) {
      const page = await fetch(base, { signal: AbortSignal.timeout(3000) }).catch(() => null)
      if (page?.ok) {
        assert.match(await page.text(), /<script\b/i, '未找到工作台前端')
        break
      }
      if (child.exitCode !== null || child.signalCode || Date.now() > end) throw new Error('工作台启动失败')
      await delay(250)
    }
    if (!session) {
      await checkBunSwitch()
      await request('/config', { provider: 'deepseek-official', model: 'deepseek-chat' })
      const { sessionId } = await request('/sessions', {})
      assert.ok(sessionId, 'DSH 会话创建失败')
      return sessionId
    }
    assert.ok((await request('/status')).ready, '重启后 DSH 未就绪')
    assert.ok((await request('/sessions')).some(item => item.id === session), 'DSH 会话未恢复')
  } finally {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 20000)
    try { await exited } finally { clearTimeout(timer) }
  }
}

await check(await check())
console.log('ALemonX', version, process.arch, '工作台、Node.js → Bun、DSH 初始化和会话恢复验证通过')
