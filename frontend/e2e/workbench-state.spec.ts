import { test, expect } from '@playwright/test'

const url = '/e2e/fixtures/workbench-state.html'
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/robot/runtime?*', route =>
    route.fulfill({ json: { name: '运行中' } })
  )
})
test('旧偏好保留普通草稿并清理敏感草稿，重新编辑也不落盘', async ({ page }) => {
  const key = 'persist:alemonx-workspace'
  await page.goto(url)
  await page.evaluate(
    key =>
      localStorage.setItem(
        key,
        JSON.stringify({
          drafts: JSON.stringify({
            '/bot:notes.txt': '历史草稿',
            '/bot:.env': 'old-secret',
            '/bot:.npmrc': 'registry-secret',
            '/bot:alemon.config.yaml': 'config-secret'
          }),
          developerMode: 'true',
          _persist: JSON.stringify({ version: -1, rehydrated: true })
        })
      ),
    key
  )
  await page.reload()
  await expect(page.getByText('开发模式')).toBeVisible()
  await expect(page.getByText('历史草稿')).toBeVisible()
  await expect(page.getByText('未编辑')).toBeVisible()
  await page.getByText('编辑环境').click()
  await expect(page.getByText('已编辑')).toBeVisible()
  const saved = await page.evaluate(key => localStorage.getItem(key), key)
  expect(saved).toContain('历史草稿')
  expect(saved).not.toContain('secret')
  await page.reload()
  await expect(page.getByText('未编辑')).toBeVisible()
})
test('引导与工作台前进后退保留目录编码、重复参数和锚点', async ({ page }) => {
  await page.goto(url)
  await page.getByRole('button', { name: '引导' }).click()
  await expect(page.getByText('引导步骤 3')).toBeVisible()
  await page.getByRole('button', { name: '工作台' }).click()
  const target = '/dashboard/robot?root=%2Fbot%2BA&page=robot&id=001&id=002#run'
  await expect(page.getByText(target, { exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByText('引导步骤 3')).toBeVisible()
  await page.goForward()
  await expect(page.getByText(target, { exact: true })).toBeVisible()
})
test('相同机器人复用查询，主动刷新只更新匹配的运行时', async ({ page }) => {
  const counts: Record<string, number> = {}
  await page.route('**/api/v1/robot/runtime?*', route => {
    const key = new URL(route.request().url()).searchParams.get('root')!
    counts[key] = (counts[key] ?? 0) + 1
    return route.fulfill({ json: { name: key + counts[key] } })
  })
  await page.goto(url)
  await expect(page.getByText('/a1', { exact: true })).toHaveCount(2)
  await expect(page.getByText('/b1', { exact: true })).toBeVisible()
  await page.getByText('刷新甲').click()
  await expect(page.getByText('/a2', { exact: true })).toHaveCount(2)
  expect(counts).toEqual({ '/a': 2, '/b': 1 })
})
