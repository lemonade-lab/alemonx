import { expect, test } from '@playwright/test'

test('scrolling preserves both axes and supports pointer, keyboard and wheel', async ({
  page
}) => {
  await page.goto('/')
  await page.waitForSelector('style[data-alx-scrollbar-theme]', {
    state: 'attached'
  })
  await page.evaluate(() => {
    const panel = document.createElement('div')
    panel.id = 'scroll-fixture'
    panel.tabIndex = 0
    panel.style.cssText =
      'position:fixed;left:20px;top:40px;width:300px;height:160px;overflow:auto;z-index:2147483644'
    panel.innerHTML = '<div style="width:100%;height:40px"></div>'
    document.body.append(panel)
  })
  const panel = page.locator('#scroll-fixture')
  const size = () =>
    panel.evaluate(el => [
      el.clientWidth,
      el.clientHeight,
      el.firstElementChild!.clientWidth
    ])
  expect(await size()).toEqual([300, 160, 300])
  await panel.evaluate(el =>
    el.insertAdjacentHTML(
      'beforeend',
      '<div style="width:1100px;height:900px"></div>'
    )
  )
  await panel.hover()
  expect(await size()).toEqual([300, 160, 300])
  const y = page.locator('[data-alx-thumb=y]')
  const x = page.locator('[data-alx-thumb=x]')
  await expect(y).toBeVisible()
  await expect(x).toBeVisible()
  for (const [thumb, dx, dy] of [
    [y, 0, 90],
    [x, 150, 0]
  ] as const) {
    const box = (await thumb.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(
      box.x + box.width / 2 + dx,
      box.y + box.height / 2 + dy,
      { steps: 5 }
    )
    await page.mouse.up()
    await expect
      .poll(() =>
        panel.evaluate((el, dy) => (dy ? el.scrollTop : el.scrollLeft), dy)
      )
      .toBeGreaterThan(200)
  }
  await panel.focus()
  await page.keyboard.press('Home')
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBe(0)
  await panel.hover()
  await page.mouse.wheel(0, 105)
  await expect
    .poll(() => panel.evaluate(el => el.scrollTop))
    .toBeGreaterThan(50)
  expect(await size()).toEqual([300, 160, 300])
})
