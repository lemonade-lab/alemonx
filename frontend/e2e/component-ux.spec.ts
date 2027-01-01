import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/ux-regression', route =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<div id="root"></div><script type="module">
    import '/src/styles.css'
    import RefreshRuntime from '/@react-refresh'
    RefreshRuntime.injectIntoGlobalHook(window)
    window.$RefreshReg$ = () => {}
    window.$RefreshSig$ = () => type => type
    window.__vite_plugin_react_preamble_installed__ = true
    await import('/e2e/fixtures/component-ux.tsx')
    </script>`
    })
  )
  await page.route('**/api/v1/robot/journey?*', route =>
    route.fulfill({
      json: route.request().method() === 'POST'
        ? { reply: '你好' }
        : { configured: false }
    })
  )
  await page.goto('/ux-regression')
})
test('配置编辑保留注释和焦点，提示重复键，危险操作优先聚焦取消', async ({
  page
}) => {
  const secret = page.getByLabel('BOT_TOKEN 的值，第 1 项')
  await expect(secret).toHaveAttribute('type', 'password')
  await page.getByLabel('显示敏感值').check()
  await expect(secret).toHaveAttribute('type', 'text')
  const key = page.getByLabel('变量名，第 3 项')
  await key.fill('A')
  await expect(key).toHaveAccessibleDescription(/变量名重复/)
  await key.pressSequentially('BC')
  await expect(key).toBeFocused()
  await expect(page.locator('pre')).toHaveText(
    '# comment\nexport BOT_TOKEN=demo\nA=1\nABC=2\n'
  )
  await page.getByText('危险操作').click()
  await expect(page.getByRole('button', { name: '取消' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByText('危险操作')).toBeFocused()
})

test('模拟发送与平台连接分开，操作后才显示模拟结果', async ({ page }) => {
  const panel = page.getByRole('region', { name: '运行与连接' })
  await expect(panel.getByText('未配置平台')).toBeVisible()
  await expect(panel.getByRole('button', { name: '选择平台连接' })).toBeVisible()
  await expect(panel.getByText(/离线示例回复/)).toHaveCount(0)
  await panel.getByRole('button', { name: '模拟发送「你好」' }).click()
  await expect(panel.getByText('离线示例回复「你好」')).toBeVisible()
})

test('定位配置错误会展开分组并跳到出错的数组项', async ({ page }) => {
  await page.getByRole('button', { name: '定位首个错误' }).click()
  await expect(page.getByLabel('端口，第 1 项')).toHaveAttribute(
    'aria-invalid',
    'false'
  )
  const bad = page.getByLabel('端口，第 2 项')
  await expect(bad).toBeFocused()
  await expect(bad).toHaveAccessibleDescription(/只允许数字/)
})
