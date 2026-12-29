import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/shared-controls.html')
  await expect(page.getByRole('heading', { name: '工作台设置' })).toBeVisible()
})
test('shared input and select retain native keyboard behavior', async ({
  page
}) => {
  const name = page.getByLabel('项目名')
  await name.fill('中文项目')
  await name.press('Tab')
  const env = page.getByLabel('环境')
  await expect(env).toBeFocused()
  await env.press('r')
  await expect(env).toHaveValue('远程')
  await expect(name).toHaveValue('中文项目')
})
test('menu navigation wraps and skips unavailable actions', async ({
  page
}) => {
  const first = page.getByRole('menuitem', { name: '查看' })
  const last = page.getByRole('menuitem', { name: '导出' })
  await first.press('ArrowDown')
  await expect(last).toBeFocused()
  await last.press('ArrowDown')
  await expect(first).toBeFocused()
  await first.press('ArrowUp')
  await expect(last).toBeFocused()
  await last.press('Home')
  await expect(first).toBeFocused()
})
test('shared controls and dialog have accessible names and restore focus', async ({
  page
}) => {
  const scan = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  }
  await scan()
  const trigger = page.getByRole('button', { name: '编辑' })
  await trigger.press('Enter')
  await expect(page.getByRole('dialog', { name: '编辑配置' })).toBeVisible()
  await expect(page.getByLabel('新名称')).toBeFocused()
  await scan()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})
