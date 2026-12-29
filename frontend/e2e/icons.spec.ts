import { expect, test } from '@playwright/test'
import * as icons from '../src/components/icons'

test('工作台图标在两种尺寸下均有有效路径，继承颜色并保留无障碍名称', async ({
  page
}) => {
  const errors: string[] = []
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/e2e/fixtures/icons.html')
  const count = Object.keys(icons).length
  await expect(page.locator('svg')).toHaveCount(2 * count)
  await expect(page.getByRole('img')).toHaveCount(count)
  await expect(page.getByRole('img', { name: 'ChevronRight' })).toBeVisible()
  const invalid = await page.locator('svg').evaluateAll(nodes =>
    nodes.flatMap((svg, i) => {
      const path = svg.querySelector('path')
      const size = i % 2 ? 24 : 16
      const bounds = svg.getBoundingClientRect()
      if (
        !path ||
        path.getTotalLength() <= 0 ||
        bounds.width !== size ||
        bounds.height !== size ||
        getComputedStyle(path).stroke !== 'rgb(142, 75, 19)'
      )
        return [svg.dataset.icon]
      const { x, y, width, height } = path.getBBox()
      return x < 1 || y < 1 || x + width > 23 || y + height > 23
        ? [svg.dataset.icon]
        : []
    })
  )
  expect(invalid).toEqual([])
  expect(errors).toEqual([])
})
