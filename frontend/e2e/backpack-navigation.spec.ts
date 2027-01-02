import { expect, test, type Page } from '@playwright/test'
import type { PackageConfigField } from '../src/store/workspaceApi'
import {
  migrateNavigationValues,
  navigationKey
} from '../src/store/navigationStore'

const sample = {
  name: 'fixture-plugin',
  version: '1.2.3',
  description: '示例插件',
  path: '/test/robot/packages/fixture-plugin',
  valid: true
}
async function fixture(
  page: Page,
  options: {
    migration?: boolean
    dataFile?: boolean
    blocked?: boolean
    dirty?: boolean
    ahead?: number
    latest?: string
    fail?: boolean
    delayList?: boolean
    sortable?: boolean
    fields?: PackageConfigField[]
    longDocument?: boolean
  } = {}
) {
  const operations: Array<{ name: string; version: string; force?: boolean }> =
    []
  const second = {
    ...sample,
    name: 'second-plugin',
    path: '/test/robot/packages/second-plugin'
  }
  let appOrder = options.sortable ? [sample.name, second.name] : [sample.name]
  const moves: Array<{ source: string; target: string; after: boolean }> = []
  const configSaves: Array<{ name: string; values: Record<string, unknown> }> =
    []
  let version = sample.version
  let versionQueries = 0
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/robot/packages')) {
      if (options.delayList)
        await new Promise(resolve => setTimeout(resolve, 200))
      return route.fulfill({
        json: {
          items: [{ ...sample, version }, ...(options.sortable ? [second] : [])]
        }
      })
    }
    if (url.pathname.endsWith('/packages/status')) {
      const status = {
        name: sample.name,
        source: 'git',
        current: '1234567',
        branch: 'main',
        enabled: true,
        dirty: options.dirty,
        issues: []
      }
      return route.fulfill({
        json: url.searchParams.has('package') ? status : { items: [status] }
      })
    }
    if (url.pathname.endsWith('/robot/transfer') && url.searchParams.get('action') === 'preflight') {
      return route.fulfill({json:{current:'1234567',target:'abcdef0123456789',sourceCommit:'1234567890',allowed:!options.blocked && !options.dataFile,
        migrations:options.migration ? ['lib/migrate-contacts.js'] : [],
        syncDependencies:options.migration, dataFiles:options.dataFile ? ['data/chat.sqlite'] : [],
        advice:options.dataFile ? '禁止覆盖运行数据' : '不满足运行要求',changedFiles:1,changeCount:1,changes:[{group:'配置',name:'contact.apiKey',action:'新增',after:'string · 必填'}]}})
    }
    if (url.pathname.endsWith('/package-versions')) {
      versionQueries++
      if (options.fail)
        return route.fulfill({
          status: 502,
          json: { error: '版本服务暂不可用' }
        })
      return route.fulfill({
        json: {
          source: 'git',
          current: '1234567',
          latest: options.latest ?? 'abcdef0123456789',
          versions: ['abcdef0123456789'],
          branch: 'main',
          ahead: options.ahead,
          dirty: options.dirty
        }
      })
    }
    if (url.pathname.endsWith('/robot/manifest'))
      return route.fulfill({
        json: {
          private: true,
          workspacesEnabled: true,
          workspaces: ['packages/*']
        }
      })
    if (url.pathname.endsWith('/robot/apps')) {
      if (route.request().method() === 'PATCH') {
        const move = route.request().postDataJSON()
        moves.push(move)
        appOrder = appOrder.filter(name => name !== move.source)
        appOrder.splice(
          appOrder.indexOf(move.target) + Number(move.after),
          0,
          move.source
        )
        return route.fulfill({ json: {} })
      }
      return route.fulfill({ json: { items: appOrder } })
    }
    if (url.pathname.endsWith('/package-config'))
      return route.fulfill({
        json: {
          namespace: sample.name,
          fields: options.fields ?? [],
          values: {}
        }
      })
    if (url.pathname.endsWith('/package-readme')) {
      const sections = options.longDocument
        ? Array.from({ length: 60 }, (_, index) => `## 文档第 ${index + 1} 节\n\n测试段落。`).join('\n\n')
        : ''
      return route.fulfill({ json: { output: `# 示例插件文档\n\n${sections}` } })
    }
    return route.fulfill({ json: { items: [] } })
  })
  await page.exposeFunction(
    'saveFixtureConfig',
    (name: string, values: Record<string, unknown>) => {
      configSaves.push({ name, values })
      return true
    }
  )
  await page.exposeFunction(
    'replaceFixturePackage',
    (input: { name: string; version: string; force?: boolean }) => {
      operations.push(input)
      version = '1.2.4'
      return true
    }
  )
  await page.route('**/backpack-regression**', route =>
    route.fulfill({
      contentType: 'text/html',
      body: `
    ${options.longDocument
      ? '<div class="robot-workspace-content" style="height:100dvh"><div id="root" class="console-page"></div></div>'
      : '<div id="root"></div>'}<script type="module">
    import '/src/styles.css';
    import RefreshRuntime from '/@react-refresh';
    RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$=()=>{}; window.$RefreshSig$=()=>type=>type;
    window.__vite_plugin_react_preamble_installed__=true;
    const {default:React}=await import('/node_modules/.vite/deps/react.js');
    const {default:ReactDOM}=await import('/node_modules/.vite/deps/react-dom_client.js');

    const {restoreStore}=await import('/src/store/guideStore.ts');
    const {BackpackPanel}=await import('/src/components/Dashboard.tsx');
    const {useLocalPackagesQuery,useMoveAppMutation}=await import('/src/store/workspaceApi.ts');
    await restoreStore();
    const root=new URLSearchParams(location.search).get('root')||'/test/robot';
    function Fixture(){const [moveApp]=useMoveAppMutation();const {currentData,isFetching,error,refetch}=useLocalPackagesQuery(root);return React.createElement(BackpackPanel,{
      root,items:currentData?.items??[],loading:isFetching,failed:!!error,busy:false,onRefresh:refetch,
      onSetPrivate:async()=>true,onSaveConfig:window.saveFixtureConfig,onConfigChanged:async()=>{},onSetAppEnabled:async()=>{},onMoveApp:(source,target,after)=>moveApp({root,source,target,after}).unwrap(),onRemove:async()=>{},
      onReplace:(name,version,force)=>window.replaceFixturePackage({name,version,force}),onPackageAction:async(action,name)=>action==='safe-update-backpack-plugins' && window.replaceFixturePackage({name,version:'safe-update'}),onOpenLogs:()=>{},onClone:()=>{},onOpenPlugins:()=>{}
    })}
    ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(React.Fragment,null,React.createElement(Fixture)));
    </script>`
    })
  )
  await page.goto('/backpack-regression')
  return {
    operations,
    moves,
    configSaves,
    versionQueries: () => versionQueries
  }
}

test('plugin configuration groups fit a narrow panel and save nested edits', async ({
  page
}) => {
  const address = 'https://example.test/' + 'long-address'.repeat(16)
  await page.setViewportSize({ width: 720, height: 800 })
  const { configSaves } = await fixture(page, {
    fields: [
      {
        name: 'login',
        type: 'object',
        required: false,
        description: '网页登录服务',
        config: [
          {
            name: 'publicUrl',
            type: 'string',
            required: false,
            description: '登录页地址',
            default: address
          }
        ]
      },
      {
        name: 'help',
        type: 'object',
        required: false,
        description: 'QQ 可点击 Markdown 帮助',
        config: [
          {
            name: 'enabled',
            type: 'boolean',
            required: false,
            description: '启用帮助'
          }
        ]
      }
    ]
  })
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark'
  })
  await page.getByRole('button', { name: /fixture-plugin.*v1.2.3/ }).click()
  await page.getByRole('tab', { name: '配置', exact: true }).click()
  const panel = page.getByRole('region', { name: '插件配置' })
  const login = panel.locator('details').filter({ hasText: '网页登录服务' })
  const help = panel
    .locator('details')
    .filter({ hasText: 'QQ 可点击 Markdown 帮助' })
  const addressField = login.getByRole('textbox', { name: /登录页地址/ })
  await expect(addressField).toBeHidden()
  await login.locator('summary').click()
  await expect(login).toHaveCSS('background-color', 'rgb(33, 30, 25)')
  await expect(addressField).toHaveValue('')
  const loginBox = (await login.boundingBox())!
  const helpBox = (await help.boundingBox())!
  expect(helpBox.y).toBeGreaterThanOrEqual(loginBox.y + loginBox.height)
  expect(helpBox.width).toBe(loginBox.width)
  await page.setViewportSize({ width: 360, height: 800 })
  const tabs = page.getByRole('tablist', { name: '插件详情' })
  const tabGeometry = await tabs.getByRole('tab').evaluateAll(buttons =>
    buttons.map(button => {
      const icon = button.querySelector('svg')!.getBoundingClientRect()
      const label = button.querySelector('span')!.getBoundingClientRect()
      return {
        gap: label.left - icon.right,
        top: button.getBoundingClientRect().top,
        labelHeight: label.height,
        lineHeight: Number.parseFloat(getComputedStyle(button).lineHeight)
      }
    })
  )
  expect(tabGeometry).toHaveLength(6)
  for (const tab of tabGeometry) {
    expect(tab.gap).toBeGreaterThanOrEqual(4)
    expect(tab.top).toBe(tabGeometry[0].top)
    expect(tab.labelHeight).toBeLessThanOrEqual(tab.lineHeight + 1)
  }
  await expect(login.getByText(`默认：${address}`)).toBeVisible()
  expect(await panel.evaluate(el => el.scrollWidth)).toBe(
    await panel.evaluate(el => el.clientWidth)
  )
  await addressField.fill('https://login.example.test')
  await expect
    .poll(() => configSaves)
    .toEqual([
      {
        name: sample.name,
        values: { login: { publicUrl: 'https://login.example.test' } }
      }
    ])
  await expect(panel.getByRole('status')).toHaveText('已保存')
})

test('dragging an enabled plugin saves and reloads its loading order', async ({
  page
}) => {
  const { moves } = await fixture(page, { sortable: true })
  const first = page.getByRole('button', {
    name: '调整 fixture-plugin 的加载顺序'
  })
  const second = page.getByRole('button', {
    name: '调整 second-plugin 的加载顺序'
  })
  await expect(second).toBeVisible()
  await second.dragTo(first.locator('xpath=ancestor::article[1]'), {
    targetPosition: { x: 20, y: 8 }
  })
  await expect
    .poll(() => moves)
    .toEqual([
      { source: 'second-plugin', target: 'fixture-plugin', after: false }
    ])
  const handles = page.getByRole('button', { name: /的加载顺序/ })
  await expect(handles.first()).toHaveAccessibleName(
    '调整 second-plugin 的加载顺序'
  )
  await page.reload()
  await expect(handles.first()).toHaveAccessibleName(
    '调整 second-plugin 的加载顺序'
  )
})

test('list shows installed version and Git revision, then updates without opening details', async ({
  page
}) => {
  const state = await fixture(page)
  await expect(page.getByText('v1.2.3', { exact: true })).toBeVisible()
  await expect(page.getByText('Git main · 1234567')).toBeVisible()
  expect(state.versionQueries()).toBe(0)
  await page.getByRole('button', { name: '更新 fixture-plugin' }).click()
  await expect(page.getByText('v1.2.4', { exact: true })).toBeVisible()
  expect(state.operations).toEqual([
    { name: sample.name, version: 'safe-update' }
  ])
  await expect(page.getByRole('tablist', { name: '插件详情' })).toHaveCount(0)
})

test('blocked Git update shows required fields without changing the plugin', async ({page}) => {
  const state = await fixture(page, {blocked:true})
  await page.getByRole('button', {name:'更新 fixture-plugin'}).click()
  await expect(page.getByRole('alert')).toContainText('不满足运行要求')
  await expect(page.getByText(/contact.apiKey.*必填/)).toBeVisible()
  expect(state.operations).toEqual([])
})

test('dirty plugins never force-update from the list', async ({ page }) => {
  const state = await fixture(page, { dirty: true })
  await page.getByRole('button', { name: '更新 fixture-plugin' }).click()
  await expect(page.getByRole('alert')).toContainText('本地修改')
  expect(state.operations).toEqual([])
})

test('short Git hash recognizes latest, and version-service errors remain retryable', async ({
  page
}) => {
  const state = await fixture(page, { latest: '123456789abcdef' })
  await page.getByRole('button', { name: '更新 fixture-plugin' }).click()
  await expect(page.getByText('已是最新版本')).toBeVisible()
  expect(state.operations).toEqual([])
})

test('failed version lookup reports error without updating', async ({
  page
}) => {
  const state = await fixture(page, { fail: true })
  await page.getByRole('button', { name: '更新 fixture-plugin' }).click()
  await expect(page.getByRole('alert')).toContainText('版本服务暂不可用')
  await expect(
    page.getByRole('button', { name: '更新 fixture-plugin' })
  ).toBeEnabled()
  expect(state.operations).toEqual([])
})

test('selected plugin and tab survive delayed loading on reload and remain scoped per robot', async ({
  page
}) => {
  await fixture(page, { delayList: true })
  await page.getByRole('button', { name: /fixture-plugin.*v1.2.3/ }).click()
  await page.getByRole('tab', { name: '文档', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '示例插件文档' })
  ).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        () => localStorage.getItem('persist:alemonx-navigation') ?? ''
      )
    )
    .toContain('readme')
  await page.reload()
  await expect(
    page.getByRole('tab', { name: '文档', exact: true })
  ).toHaveAttribute('aria-selected', 'true')
  await page.goto('/backpack-regression?root=/test/another-robot')
  await expect(
    page.getByRole('button', { name: '更新 fixture-plugin' })
  ).toBeVisible()
  await expect(page.getByRole('tablist', { name: '插件详情' })).toHaveCount(0)
  await page.goto('/backpack-regression')
  await expect(
    page.getByRole('tab', { name: '文档', exact: true })
  ).toHaveAttribute('aria-selected', 'true')
})

test('a long plugin document scrolls inside its body while the tabs stay in place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 620 })
  await fixture(page, { longDocument: true })
  await page.getByRole('button', { name: /fixture-plugin.*v1.2.3/ }).click()
  const tabs = page.getByRole('tablist', { name: '插件详情' })
  await tabs.getByRole('tab', { name: '文档', exact: true }).click()
  const lastHeading = page.getByRole('heading', { name: '文档第 60 节', exact: true })
  const initialY = (await tabs.boundingBox())!.y

  await lastHeading.scrollIntoViewIfNeeded()
  await expect(lastHeading).toBeInViewport()
  await expect(tabs).toBeInViewport()
  expect((await tabs.boundingBox())!.y).toBe(initialY)
  expect(await page.locator('[data-workbench-body]').evaluate(body => body.scrollTop)).toBeGreaterThan(0)

  await tabs.getByRole('tab', { name: '概览', exact: true }).click()
  await tabs.getByRole('tab', { name: '文档', exact: true }).click()
  await expect(page.getByRole('heading', { name: '示例插件文档' })).toBeInViewport()
})

test('navigation migration rejects unknown areas and non-navigation values', () => {
  const key = navigationKey('backpack.tab', ['/robot', 'plugin'])
  expect(
    migrateNavigationValues({
      [key]: 'readme',
      'password': 'secret',
      '["credentials"]': 'secret',
      '["env.editor"]': 'text',
      '["npmrc.editor"]': 'text',
      '["settings.section"]': { password: 'secret' }
    })
  ).toEqual({ [key]: 'readme' })
  expect(migrateNavigationValues(null)).toEqual({})
})

test('navigation scopes recognize Windows and UNC paths without folding Unix paths', () => {
  expect(navigationKey('backpack.tab', ['C:\\Bots\\Demo', 'plugin'])).toBe(
    navigationKey('backpack.tab', ['c:/bots/demo/', 'plugin'])
  )
  expect(
    navigationKey('backpack.tab', ['\\\\HOST\\Share\\Demo', 'plugin'])
  ).toBe(navigationKey('backpack.tab', ['//host/share/demo', 'plugin']))
  expect(navigationKey('backpack.tab', ['/Bots/Demo', 'plugin'])).not.toBe(
    navigationKey('backpack.tab', ['/bots/demo', 'plugin'])
  )
})

test('migration needs consent and can be retried without leaving the list', async ({ page }) => {
  const state = await fixture(page, { migration: true })
  const update = page.getByRole('button', { name: '更新 fixture-plugin' })
  let warning = ''
  page.once('dialog', async dialog => {
    warning = dialog.message()
    await dialog.dismiss()
  })
  await update.click()
  await expect(page.getByText(/已取消迁移/)).toBeVisible()
  expect(warning).toContain('不包含 SQLite')
  expect(warning).toContain('migrate-contacts.js')
  await expect(page.getByText(/自动安装工作区依赖/)).toBeVisible()
  expect(state.operations).toHaveLength(0)
  page.once('dialog', dialog => dialog.accept())
  await update.click()
  await expect.poll(() => state.operations.length).toBe(1)
})

test('runtime data paths are visible and cannot be updated', async ({ page }) => {
  const state = await fixture(page, { dataFile: true })
  await page.getByRole('button', { name: '更新 fixture-plugin' }).click()
  await expect(page.getByText(/data\/chat.sqlite/)).toBeVisible()
  expect(state.operations).toHaveLength(0)
})

test('batch skips a declined migration', async ({ page }) => {
  const state = await fixture(page, { migration: true })
  await page.getByRole('checkbox', { name: '选择 fixture-plugin' }).check()
  const dialogs: string[] = []
  page.on('dialog', async dialog => {
    dialogs.push(dialog.message())
    await dialog.dismiss()
  })
  await page.getByRole('button', {name: '安全更新 Git 插件'}).click()
  await expect.poll(() => dialogs.length).toBe(2)
  expect(dialogs[1]).toContain('取消迁移')
  expect(state.operations).toHaveLength(0)
})

test('force switch on a clean plugin uses guarded checkout without a dialog', async ({ page }) => {
  const state = await fixture(page)
  await page.getByRole('button', { name: /fixture-plugin.*v1.2.3/ }).click()
  await page.getByRole('tab', { name: '版本', exact: true }).click()
  await page.getByRole('button', { name: '强制切换', exact: true }).click()
  await expect.poll(() => state.operations).toEqual([
    { name: sample.name, version: 'abcdef0123456789' }
  ])
  await expect(page.getByText('强制切换 commit')).toHaveCount(0)
})

for (const options of [{ dirty: true }, { ahead: 1 }]) {
  test('force switch requires consent for ' + JSON.stringify(options), async ({ page }) => {
    const state = await fixture(page, options)
    await page.getByRole('button', { name: /fixture-plugin.*v1.2.3/ }).click()
    await page.getByRole('tab', { name: '版本', exact: true }).click()
    await page.getByRole('button', { name: '强制切换', exact: true }).click()
    const confirm = page.getByRole('button', { name: '丢弃修改并切换' })
    await expect(confirm).toBeVisible()
    expect(state.operations).toHaveLength(0)
    await confirm.click()
    await expect.poll(() => state.operations).toEqual([
      { name: sample.name, version: 'abcdef0123456789', force: true }
    ])
  })
}
