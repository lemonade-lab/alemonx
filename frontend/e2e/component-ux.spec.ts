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

test('提及候选支持键盘，确认选词与换行都不会误发', async ({ page }) => {
  const input = page.getByLabel('消息内容')
  const count = page.getByLabel('发送次数')
  await input.fill('你好 @')
  await input.press('ArrowDown')
  await expect(page.getByRole('option', { selected: true })).toContainText(
    '小王'
  )
  await input.press('Enter')
  await expect(input).toHaveValue('你好 @小王 ')
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await input.press('Shift+Enter')
  await expect(count).toHaveText('0')
  await page.getByRole('button', { name: '提及成员' }).click()
  await input.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await input.press('Enter')
  await expect(count).toHaveText('1')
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
