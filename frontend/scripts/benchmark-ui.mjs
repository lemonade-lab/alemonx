// Run after yarn build. Fresh Chrome contexts use the production bundle and fixed API fixtures.
import { chromium } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
const directory = process.argv[2]
const reference = process.argv[3]
if (directory) fs.mkdirSync(directory, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
try {
  for (const mode of ['guide', 'dashboard']) {
    const result = []
    for (let i = 0; i < 8; i++) {
      const p = await b.newPage({
          viewport: { width: 1280, height: 800 },
          reducedMotion: 'reduce'
        }),
        errors = [],
        assets = new Set()
      p.on('pageerror', e => errors.push(e.message))
      await p.route('**/*', r => {
        const url = new URL(r.request().url()),
          file = url.pathname
        if (url.hostname !== '127.0.0.1') return r.abort()
        if (file.startsWith('/api/'))
          return r.fulfill({
            json:
              {
                '/api/v1/auth/status': { enabled: false },
                '/api/v1/goals': [
                  { id: 'web', title: 'Web 工作台', steps: [], description: '' }
                ],
                '/api/v1/releases': [],
                '/api/v1/checks': { ready: true, checks: [] },
                '/api/v1/workspace/robots': { initialized: true, projects: [] },
                '/api/v1/setup/plugins': [],
                '/api/v1/robot/tasks': []
              }[file] || {}
          })
        const f = path.resolve('../internal/cli/dist', '.' + file)
        if (!f.startsWith(path.resolve('../internal/cli/dist') + path.sep)) return r.abort()
        if (file.startsWith('/assets/') && /\.(js|css)$/.test(file))
          assets.add(f)
        return r.fulfill({
          path:
            fs.existsSync(f) && fs.statSync(f).isFile()
              ? f
              : path.resolve('../internal/cli/dist/index.html')
        })
      })
      await p.addInitScript(
        sel => {
          const o = new MutationObserver(() => {
            const el = document.querySelector(sel)
            if (el && el.getBoundingClientRect().height) {
              window.readyMS = performance.now()
              o.disconnect()
            }
          })
          o.observe(document, { childList: true, subtree: true })
        },
        mode === 'guide' ? '.wizard-actions' : '.workbench-content-body'
      )
      await p.goto(
        'http://127.0.0.1:4195/' +
          (mode === 'guide' ? 'guide/web/step/1' : 'dashboard/robot')
      )
      await p.waitForFunction(() => window.readyMS > 0, null, { timeout: 8000 })
      await p.waitForTimeout(450)
      if (!i && directory) {
        const image = await p.screenshot()
        const file = mode + '.png'
        const hash = data => createHash('sha256').update(data).digest('hex')
        const expected =
          reference && fs.readFileSync(path.join(reference, file))
        if (expected && hash(image) === hash(expected))
          console.log(mode, '与基准截图一致')
        else {
          fs.writeFileSync(path.join(directory, file), image, { flag: 'wx' })
          if (expected) {
            console.error(mode, '截图有差异')
            process.exitCode = 1
          }
        }
      }
      const time = await p.evaluate(() => window.readyMS)
      if (errors.length) throw Error(errors[0])
      if (i)
        result.push([
          Math.round(time),
          assets.size,
          Math.round(
            [...assets].reduce(
              (a, x) =>
                a + fs.statSync(fs.existsSync(x + '.gz') ? x + '.gz' : x).size,
              0
            ) / 102.4
          ) / 10
        ])
      await p.close()
    }
    const median = idx =>
      result.map(row => row[idx]).sort((a, b) => a - b)[
        Math.floor(result.length / 2)
      ]
    console.log(mode, {
      mountMs: median(0),
      assets: median(1),
      gzipKiB: median(2),
      samples: result
    })
  }
} finally {
  await b.close()
}
