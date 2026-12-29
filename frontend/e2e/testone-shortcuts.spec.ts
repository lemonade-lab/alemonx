import { parse, stringify } from 'flatted'
import { expect, test, type Page } from '@playwright/test'

async function openTestone(page: Page, mode: 'browser' | 'desktop' | 'composer' | 'timer' | 'lifecycle' | 'list' | 'items' | 'overlays' | 'socket') {
  if (mode === 'desktop') {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' })
      Object.assign(window, {
        webkit: { messageHandlers: { external: { postMessage: () => {} } } }
      })
    })
  }
  await page.route('**/testone-shortcuts-fixture', route =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `
        <button type="button">测试台外的按钮</button>
        <div id="testone" class="testone-root testone-window"></div>
        <div id="composer"></div>
        <output aria-label="发送次数">0</output>
        <script type="module">
          import '/src/styles.css';
          import '/src/features/testone/testone.scss';
          import RefreshRuntime from '/@react-refresh';
          RefreshRuntime.injectIntoGlobalHook(window);
          window.$RefreshReg$ = () => {};
          window.$RefreshSig$ = () => type => type;
          window.__vite_plugin_react_preamble_installed__ = true;
          if (${mode === 'timer'}) await import('/e2e/fixtures/testone-timer.tsx');
          else if (${mode === 'lifecycle'}) await import('/e2e/fixtures/testone-timer-lifecycle.tsx');
          else if (${mode === 'items'}) await import('/e2e/fixtures/testone-items.tsx');
          else if (${mode === 'list'}) await import('/e2e/fixtures/testone-list.tsx');
          else if (${mode === 'socket'}) await import('/e2e/fixtures/testone-socket.tsx');
          else if (${mode === 'overlays'}) await import('/e2e/fixtures/testone-overlays.tsx');
          else {
            const { default: React } = await import('/node_modules/.vite/deps/react.js');
            const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');


            const { default: Testone } = await import('/src/features/testone/pages/App.tsx');
            const { default: SlateTextarea } = await import('/src/features/testone/component/SlateTextarea.tsx');
            if (${mode === 'composer'}) {
              const output = document.querySelector('output');
              ReactDOM.createRoot(document.getElementById('composer')).render(
                React.createElement(React.Fragment,null, React.createElement(SlateTextarea, {
                  value: '消息',
                  onClickSend: () => { output.textContent = String(Number(output.textContent) + 1); }
                }))
              );
            } else {
              ReactDOM.createRoot(document.getElementById('testone')).render(
                React.createElement(React.Fragment,null, React.createElement(Testone, { theme: 'dark' }))
              );
            }
          }
        </script>
      `
    })
  )
  await page.goto('/testone-shortcuts-fixture')
}

test('browser TestOne leaves navigation and clearing shortcuts to the browser', async ({ page }) => {
  await openTestone(page, 'browser')
  const content = page.getByRole('region', { name: '机器人测试台' })
  const handled = await content.evaluate(node =>
    ['metaKey', 'ctrlKey'].flatMap(modifier =>
      ['1', '2', '3', '4', 'k'].map(key =>
        !node.dispatchEvent(new KeyboardEvent('keydown', {
          key, [modifier]: true, bubbles: true, cancelable: true
        }))
      )
    )
  )
  expect(handled).toEqual(Array(10).fill(false))
  await expect(page.getByRole('heading', { name: /ALemonTestOne 使用说明/ })).toHaveCount(0)
})

test('desktop TestOne shortcuts follow focus and use the platform modifier', async ({ page }) => {
  await openTestone(page, 'desktop')
  const help = page.getByRole('heading', { name: /ALemonTestOne 使用说明/ })
  await page.getByRole('button', { name: '测试台外的按钮' }).focus()
  await page.keyboard.press('Meta+4')
  await expect(help).toHaveCount(0)

  await page.getByRole('region', { name: '机器人测试台' }).focus()
  await page.keyboard.press('Control+4')
  await expect(help).toHaveCount(0)
  await page.keyboard.press('Meta+4')
  await expect(help).toBeVisible()
  await expect(page.getByText('⌘+4', { exact: true })).toBeVisible()
  await page.getByRole('combobox',{name:'快速定位'}).selectOption({label:'键盘快捷键'})
  await expect(page.getByRole('heading',{name:'键盘快捷键'})).toBeFocused()
  await expect(page.getByText('Shift+F10',{exact:true})).toBeVisible()
})

test('TestOne composer inserts line breaks without sending on modified Enter', async ({ page }) => {
  await openTestone(page, 'composer')
  const input = page.locator('#composer [contenteditable="true"]')
  const sent = page.getByLabel('发送次数')
  await input.fill('消息')
  await input.press('Shift+Enter')
  await input.press('Control+Enter')
  await expect(sent).toHaveText('0')
  await expect(input.locator('[data-slate-node="element"]')).toHaveCount(3)
  await input.press('Enter')
  await expect(sent).toHaveText('1')
})

test('TestOne special events remain reachable on a short phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openTestone(page, 'desktop')
  await page.getByText('事件', { exact: true }).click()
  const events = page.getByRole('dialog', { name: '特殊事件', exact: true })
  await expect(events.getByRole('textbox', { name: '事件附加文本' })).toBeInViewport()
  await expect(events.getByRole('button', { name: '关闭特殊事件' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(events).toBeHidden()
})

test('TestOne timer keeps its controls visible without borders in both themes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openTestone(page, 'timer')
  const dialog = page.getByRole('dialog')
  const toggle = dialog.getByRole('checkbox', { name: /循环执行/ })
  const track = toggle.locator('..').locator(':scope > [aria-hidden="true"]')
  const frequency = dialog.getByPlaceholder('1 - 12')
  await expect(frequency).toHaveAttribute('aria-invalid', 'true')
  await expect(track).toBeVisible()
  await expect.poll(async () => (await track.boundingBox())?.width).toBe(48)
  const bounds = await track.boundingBox()
  for (const { theme, on, off, error } of [
    { theme: 'light', on: 'rgb(142, 75, 19)', off: 'rgb(201, 190, 176)', error: 'rgb(253, 239, 239)' },
    { theme: 'dark', on: 'rgb(237, 183, 126)', off: 'rgb(104, 93, 78)', error: 'rgb(51, 27, 24)' }
  ]) {
    await page.evaluate(theme => { document.documentElement.dataset.theme = theme }, theme)
    await expect(frequency).toHaveCSS('background-color', error)
    await expect(track).toHaveCSS('background-color', on)
    await toggle.press('Space')
    await expect(toggle).not.toBeChecked()
    await expect(track).toHaveCSS('background-color', off)
    await expect(track).toHaveCSS('outline-width', '2px')
    expect(await track.boundingBox()).toEqual(bounds)
    await toggle.press('Space')
    await expect(toggle).toBeChecked()
  }
})

test('TestOne confirmation restores focus, shows task hints and reports success', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await openTestone(page, 'overlays')
  const trigger = page.getByRole('button', { name: '停止任务' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: /停止所有循环任务/ })
  await expect(dialog).toBeVisible()
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(328)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await dialog.getByText('循环指令甲').hover()
  await expect(page.getByRole('tooltip')).toContainText('循环指令甲')
  await dialog.getByRole('button', { name: /停止全部/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('任务已停止')).toBeVisible()
})

test('TestOne image preview zooms, rotates, flips, resets and closes', async ({ page }) => {
  await openTestone(page, 'overlays')
  const trigger = page.getByRole('button', { name: '预览图片' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '图片预览' })
  const image = dialog.getByRole('img')
  const action = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  await expect(image).toBeVisible()
  const box = (await image.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 40)
  await page.mouse.down()
  await page.mouse.move(box.x + 70, box.y + 40)
  await page.mouse.up()
  await expect.poll(async () => (await image.boundingBox())?.x).toBe(box.x + 30)
  await action('放大')
  await expect.poll(async () => (await image.boundingBox())?.width).toBe(270)
  await action('顺时针旋转')
  await expect.poll(async () => (await image.boundingBox())?.height).toBe(270)
  await action('水平翻转')
  await expect(image).toHaveCSS('transform', 'matrix(0, -1.5, -1.5, 0, 30, 0)')
  await action('重置')
  await expect.poll(async () => (await image.boundingBox())?.width).toBe(180)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await page.mouse.click(20, 100)
  await expect(dialog).toHaveCount(0)
})

test('测试台连接、接收指令和手动断开后再次连接', async ({ page }) => {
  let sessions = 0
  await page.routeWebSocket('**/testone', socket => {
    const id = ++sessions
    socket.onMessage(raw => {
      if (parse(String(raw)).type === 'init.data') {
        socket.send(stringify({
          type: 'commands',
          payload: [{ title: '指令列表 ' + id, text: 'ping', description: '' }]
        }))
      }
    })
  })
  await openTestone(page, 'socket')
  for (const id of [1, 2]) {
    await page.getByRole('button', { name: '连接', exact: true }).click()
    await expect(page.getByText('已连接')).toBeVisible()
    await expect(page.getByText('指令列表 ' + id)).toBeVisible()
    await page.getByRole('button', { name: '断开', exact: true }).click()
    await expect(page.getByText('已断开')).toBeVisible()
  }
  expect(sessions).toBe(2)
})

test('定时任务刷新执行次数，停止和卸载后不再触发', async ({ page }) => {
  await page.clock.install()
  await openTestone(page, 'lifecycle')
  const ticks = page.getByLabel('触发次数')
  await page.getByText('创建任务').click()
  await page.clock.fastForward(1000)
  await expect(page.getByText('运行中，执行 1 次')).toBeVisible()
  await page.getByText('停止任务').click()
  await page.clock.fastForward(3000)
  await expect(page.getByText('已停止，执行 1 次')).toBeVisible()
  await expect(ticks).toHaveText('1')
  await page.getByText('重新启动').click()
  await page.clock.fastForward(1000)
  await expect(ticks).toHaveText('2')
  await page.getByText('关闭任务面板').click()
  await page.clock.fastForward(3000)
  await expect(ticks).toHaveText('2')
})

test('长消息列表按实际行高定位，滚动后能返回开头', async ({ page }) => {
  await openTestone(page, 'list')
  const list = page.locator('#testone section')
  const first = page.getByText('消息 1', { exact: true })
  const last = page.getByText('消息 360', { exact: true })
  await expect(first).toBeInViewport()
  await expect(last).toHaveCount(0)
  await list.evaluate(el => { el.scrollTop = el.scrollHeight })
  await expect(last).toBeInViewport()
  await expect(first).toHaveCount(0)
  await list.evaluate(el => { el.scrollTop = 0 })
  await expect(first).toBeInViewport()
  const second = page.getByText('消息 2', { exact: true })
  await expect.poll(async () => {
    const a = await first.boundingBox()
    const b = await second.boundingBox()
    return a && b && b.y - a.y
  }).toBe(40)
})

test('指令和频道支持键盘且每次只触发一次', async ({ page }) => {
  await openTestone(page, 'items')
  const command = page.getByRole('button', { name: /查询/ })
  const channel = page.getByRole('button', { name: '大厅', pressed: true })
  await expect(command).toHaveCSS('animation-name','fadeInUp')
  await page.emulateMedia({reducedMotion:'reduce'})
  expect(await command.evaluate(node=>parseFloat(getComputedStyle(node).animationDuration))).toBeLessThan(0.01)
  await command.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('操作次数')).toHaveText('1')
  await page.keyboard.press('Tab')
  await expect(channel).toBeFocused()
  await page.keyboard.press('Space')
  await expect(page.getByLabel('操作次数')).toHaveText('2')
})

test('消息菜单能从键盘打开、导航并把焦点还给原消息', async ({page})=>{
  await openTestone(page,'items')
  const row=page.locator('[data-message-row]')
  await row.press('Shift+F10')
  const menu=page.getByRole('menu',{name:'消息操作'})
  await expect(menu).toBeVisible()
  await page.keyboard.press('End')
  await expect(menu.getByRole('menuitem').last()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(row).toBeFocused()
})

test('长消息列表停在历史时保留位置，回到末尾后跟随新消息', async ({page})=>{
  await openTestone(page,'list')
  await page.getByRole('button',{name:'回到最新'}).click()
  await expect(page.getByText('消息 360',{exact:true})).toBeInViewport()
  await page.getByRole('button',{name:'加入新消息'}).click()
  await expect(page.getByText('消息 361',{exact:true})).toBeInViewport()
  await page.locator('#testone section').evaluate(node=>{node.scrollTop=0})
  await expect(page.getByText('消息 1',{exact:true})).toBeInViewport()
  await page.getByRole('button',{name:'加入新消息'}).click()
  await expect(page.getByText('消息 1',{exact:true})).toBeInViewport()
  await expect(page.getByText('消息 362',{exact:true})).toHaveCount(0)
})

test('同一创建时间的消息编辑后立即显示新正文', async ({page}) => {
  await openTestone(page, 'items')
  await expect(page.getByText('示例', {exact:true})).toBeVisible()
  await page.getByRole('button', {name:/查询/}).click()
  await expect(page.getByText('编辑后的消息', {exact:true})).toBeVisible()
})
