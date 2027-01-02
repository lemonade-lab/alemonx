import { expect, test } from '@playwright/test'

const root = '/test/robot'
const task = {
  id: 'upgrade-under-test',
  root,
  action: 'upgrade-alemon',
  status: 'running'
}
const newerTask = {
  ...task,
  id: 'unrelated-task',
  action: 'install-package',
  status: 'completed',
  output: '另一项任务的日志'
}

for (const status of ['completed', 'failed'] as const) {
  test(`operation feedback opens the matching ${status} task`, async ({
    page
  }) => {
    let finish!: () => void
    const pending = new Promise<void>(resolve => {
      finish = resolve
    })
    await page.route('**/api/v1/**', async route => {
      const url = new URL(route.request().url())
      switch (url.pathname) {
        case '/api/v1/workspace/robots':
          return route.fulfill({
            json: {
              scope: 'test',
              local: true,
              initialized: true,
              projects: [{ id: 'robot', path: root, name: 'robot' }],
              activeProjectID: 'robot'
            }
          })
        case '/api/v1/robot/validate':
          return route.fulfill({ json: { valid: true, path: root } })
        case '/api/v1/robot/runtime':
          return route.fulfill({ json: { dependenciesComplete: true, platforms: [] } })
        case '/api/v1/robot/tasks':
          if (route.request().method() === 'POST')
            return route.fulfill({ status: 202, json: task })
          if (url.searchParams.get('id') === task.id) {
            await pending
            return route.fulfill({
              json: {
                ...task,
                status,
                output: '本次升级的完整输出',
                ...(status === 'failed' ? { error: '升级命令失败' } : {})
              }
            })
          }
          return route.fulfill({ json: [newerTask] })
        default:
          return route.fulfill({ json: { items: [] } })
      }
    })
    await page.route('**/task-feedback-regression', route =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<div id="root"></div><script type="module">
          import RefreshRuntime from '/@react-refresh';
          RefreshRuntime.injectIntoGlobalHook(window);
          window.$RefreshReg$ = () => {};
          window.$RefreshSig$ = () => type => type;
          window.__vite_plugin_react_preamble_installed__ = true;
          await import('/e2e/fixtures/data-entry.tsx');
        </script>`
      })
    )
    await page.goto('/task-feedback-regression')
    await page.getByRole('button', { name: '升级 AlemonJS' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '升级 AlemonJS' }).click()
    await expect(page.getByText('正在执行', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog', { name: '操作日志' })).toHaveCount(0)
    finish()
    await expect(
      page.getByText(status === 'failed' ? '操作未完成' : '操作完成', {
        exact: true
      })
    ).toBeVisible()
    const viewTask = page.getByRole('button', { name: '查看任务', exact: true })
    await expect(viewTask).toHaveCount(1)
    const taskWindow = page.getByRole('dialog', { name: '任务', exact: true })
    await expect(taskWindow).toHaveCount(0)
    await viewTask.click()
    await expect(
      taskWindow.getByText('本次升级的完整输出', { exact: status !== 'failed' })
    ).toBeVisible()
    if (status === 'failed')
      await expect(taskWindow.getByText('升级命令失败')).toBeVisible()
    await expect(taskWindow.getByText('另一项任务的日志')).toHaveCount(0)
  })
}

test('task window refreshes a cached selection before polling while the stream is silent', async ({ page }) => {
  const clock = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: clock })
  const running = ['alpha', 'beta'].map(id => ({ ...task, id, action: id }))
  let version = 1
  await page.route('**/api/v1/robot/tasks**', route => {
    const id = new URL(route.request().url()).searchParams.get('id')
    const selected = running.find(item => item.id === id)
    return route.fulfill({
      json: selected ? { ...selected, output: id + '-' + version } : running
    })
  })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'webkit', {
      value: { messageHandlers: { external: { postMessage() {} } } }
    })
  })
  await page.goto('/desktop-window/tasks')
  const output = page.getByLabel('任务输出')
  await expect(output).toHaveText('alpha-1')
  await page.getByRole('button', { name: /beta/ }).click()
  await expect(output).toHaveText('beta-1')
  // Freeze timers to prove that the key change itself starts the request.
  await page.clock.pauseAt(new Date(clock.getTime() + 60000))
  version++
  const refresh = page.waitForResponse(response =>
    new URL(response.url()).searchParams.get('id') === 'alpha'
  )
  await page.getByRole('button', { name: /alpha/ }).click()
  await refresh
  await page.clock.resume()
  await expect(output).toHaveText('alpha-2')
  version++
  await expect(output).toHaveText('alpha-3', { timeout: 1200 })
})

test('phone task rail switches logs for repeated operations', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const tasks = ['12:30', '12:29'].map(time => ({
    ...task,
    id: time,
    action: 'app',
    createdAt: '2026-01-01T' + time + ':00',
    output: time + ' ' + 'x'.repeat(180)
  }))
  await page.route('**/api/v1/robot/tasks**', route => {
    const id = new URL(route.request().url()).searchParams.get('id')
    return route.fulfill({ json: tasks.find(item => item.id === id) ?? tasks })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '任务', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: '任务', exact: true })
  const header = dialog.locator('.floating-window-header')
  await expect(dialog).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const back = header.getByRole('button', { name: '关闭任务' })
  await expect(back).toHaveCSS('width', '44px')
  await expect(back).toHaveCSS('height', '44px')
  const capsule = await header.evaluate(node => {
    const rect = node.getBoundingClientRect()
    const skin = getComputedStyle(node, '::before')
    return {
      left: rect.left,
      right: window.innerWidth - rect.right,
      radius: parseFloat(skin.borderTopLeftRadius),
      height: rect.height,
      fill: skin.backgroundColor
    }
  })
  expect(capsule.left).toBe(10)
  expect(capsule.right).toBe(10)
  expect(capsule.radius).toBeGreaterThanOrEqual(capsule.height / 2)
  expect(capsule.fill).toBe('rgb(239, 235, 227)')
  await expect(header).toHaveCSS('color', 'rgb(48, 42, 34)')
  const rail = dialog.locator('[data-sidebar-window-sidebar]')
  await expect(rail).toHaveCSS('width', '48px')
  const earlier = rail.getByRole('button', { name: /前台运行.*12:29/ })
  await earlier.click()
  await expect(earlier).toHaveAttribute('aria-current', 'page')
  const output = dialog.getByLabel('任务输出')
  await expect(output).toHaveText(tasks[1].output)
  expect(await output.evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0)
  await back.click()
  await expect(dialog).toBeHidden()
})
