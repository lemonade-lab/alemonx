import { expect, test, type Locator } from '@playwright/test'

function painted(editor: Locator) {
  return editor.locator('..').locator('.source-textarea-paint')
}

test('robot text shortcuts reuse the resource editor and save plain source', async ({ page }) => {
  const root = '/fixture/highlight-bot'
  const sourceFiles = new Map([
    ['alemon.config.yaml', 'port: 17117\n'],
    ['.env', '# Local configuration\nexport PORT=17117\n'],
    ['.npmrc', '@sample:registry=https://example.test/\nregistry=https://registry.example.test/\n'],
    ['package.json', '{ "name": "highlight-bot", "version": "1.0.0" }\n']
  ])
  const revisions = new Map([...sourceFiles.keys()].map(file => [file, 1]))
  await page.setViewportSize({ width: 1360, height: 850 })
  page.setDefaultTimeout(6000)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.route('**/api/v1/**', route => {
    const request = route.request()
    const target = new URL(request.url())
    switch (target.pathname) {
      case '/api/v1/auth/status':
        return route.fulfill({ json: { enabled: false } })
      case '/api/v1/workspace/robots':
        return route.fulfill({
          json: {
            scope: 'source-textareas',
            initialized: true,
            local: true,
            activeProjectID: 'bot',
            projects: [{ id: 'bot', name: 'highlight-bot', path: root }]
          }
        })
      case '/api/v1/robot': {
        if (request.method() === 'PUT') {
          const { file, content } = request.postDataJSON()
          sourceFiles.set(file, content)
          revisions.set(file, revisions.get(file)! + 1)
          return route.fulfill({ json: { output: '已保存' } })
        }
        return route.fulfill({
          json: { output: sourceFiles.get(target.searchParams.get('file') ?? '') ?? '', revision: '1' }
        })
      }
      case '/api/v1/workspace/project-files': {
        const file = target.searchParams.get('file')
        expect(target.searchParams.get('root')).toBe(root)
        if (!file) return route.fulfill({ json: { entries: [] } })
        if (request.method() === 'PUT') {
          const { content, revision } = request.postDataJSON()
          expect(revision).toBe(String(revisions.get(file)))
          sourceFiles.set(file, content)
          revisions.set(file, revisions.get(file)! + 1)
        }
        return route.fulfill({
          json: { content: sourceFiles.get(file), revision: String(revisions.get(file)) }
        })
      }
      case '/api/v1/robot/manifest':
        return route.fulfill({
          json: { name: 'highlight-bot', alemonjsConfig: [{ name: 'port', type: 'number' }] }
        })
      case '/api/v1/robot/scripts':
        return route.fulfill({ json: { items: [{ name: 'example', command: 'echo "ready"', running: false }] } })
      case '/api/v1/robot/pm2-registration':
        return route.fulfill({ json: { name: 'highlight-bot', script: './index.js', env: { PORT: '17117' } } })
      case '/api/v1/robot/tasks':
      case '/api/v1/goals':
      case '/api/v1/setup/plugins':
      case '/api/v1/catalog':
        return route.fulfill({ json: [] })
      default:
        if (target.pathname.endsWith('/stream'))
          return route.fulfill({ contentType: 'text/event-stream', body: ': fixture\n\n' })
        return route.fulfill({ status: 503, json: { error: '测试中未启用此服务' } })
    }
  })

  const dashboard = `/dashboard/robot?root=${encodeURIComponent(root)}`
  const tools = page.getByRole('navigation', { name: '工作台工具' })
  const home = tools.getByRole('button', { name: '主页', exact: true })
  const explorer = tools.getByRole('button', { name: '资源管理器', exact: true })
  const filePane = page.getByRole('region', { name: '文件内容' })
  const textShortcut = page.getByRole('button', { name: '文本', exact: true })
  async function saveSource() {
    await filePane.getByRole('button', { name: '保存', exact: true }).click()
    await expect(filePane.getByRole('status').filter({ hasText: '已保存' })).toBeVisible()
  }

  await page.goto(`${dashboard}&page=robot&section=config&editor=text`)
  const yaml = filePane.getByRole('textbox', { name: '编辑 alemon.config.yaml' })
  await expect(yaml).toBeVisible()
  await home.click()
  await textShortcut.click()
  await expect(explorer).toHaveAttribute('aria-current', 'page')
  await expect(painted(yaml).locator('.hljs-attr')).toHaveText('port:')
  const nextYaml = 'port: 17118\nname: "<img src=x>"\n'
  await yaml.fill(nextYaml)
  await expect(painted(yaml)).toContainText('<img src=x>')
  await expect(painted(yaml).locator('img')).toHaveCount(0)
  expect(sourceFiles.get('alemon.config.yaml')).toBe('port: 17117\n')
  await saveSource()
  await expect.poll(() => sourceFiles.get('alemon.config.yaml')).toBe(nextYaml)
  await home.click()

  const actions = page.getByRole('button', { name: '操作', exact: true })
  await actions.click()
  await page.getByRole('region', { name: '操作菜单' }).getByRole('button', { name: '开发模式' }).click()
  await expect(page.getByRole('button', { name: '开发模式', exact: true })).toHaveAttribute('aria-pressed', 'true')

  const robotMenu = page.getByRole('navigation', { name: '机器人功能', exact: true })
  const openConfig = async (name: string) => {
    await robotMenu.getByRole('button', { name: '配置', exact: true }).click()
    await page.getByRole('group', { name: '配置子菜单' }).getByRole('button', { name, exact: true }).click()
  }
  await actions.click()
  await openConfig('npm 源')
  await expect(page.getByLabel('自定义地址', { exact: true })).toHaveValue('https://registry.example.test/')
  await page.getByRole('combobox', { name: 'Registry', exact: true })
    .selectOption('https://registry.npmmirror.com/')
  await textShortcut.click()
  const npmrc = filePane.getByRole('textbox', { name: '编辑 .npmrc' })
  await expect(painted(npmrc).locator('.hljs-attr')).toHaveText(['@sample:registry', 'registry'])
  await expect(npmrc).toHaveValue('@sample:registry=https://example.test/\nregistry=https://registry.npmmirror.com/\n')
  await home.click()

  await robotMenu.getByRole('button', { name: '发布', exact: true }).click()
  await page.getByRole('group', { name: '发布子菜单' })
    .getByRole('button', { name: '包配置', exact: true }).click()
  const json = filePane.getByRole('textbox', { name: '编辑 package.json' })
  await expect(painted(json).locator('.hljs-attr').first()).toHaveText('"name"')
  const modifiedManifest = '{ "name": "highlight-bot", "version": "1.1.0" }\n'
  await json.fill(modifiedManifest)
  await saveSource()
  expect(sourceFiles.get('package.json')).toBe(modifiedManifest)
  await page.goto(`${dashboard}&page=build&build=manifest`)
  await expect(json).toHaveValue(modifiedManifest)

  await page.goto(`${dashboard}&page=robot&section=runtime`)
  const scripts = page.getByRole('button', { name: /脚本控制/ })
  await scripts.click()
  await scripts.locator('..').getByRole('button', { name: '编辑脚本', exact: true }).click()
  const shell = page.getByRole('dialog', { name: '编辑脚本' }).getByRole('textbox', { name: '命令' })
  await expect(painted(shell).locator('.hljs-string')).toHaveText('"ready"')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '编辑配置', exact: true }).click()
  const pm2 = page.getByRole('dialog', { name: '编辑后台配置' })
    .getByRole('textbox', { name: '环境变量（每行 KEY=value）' })
  await expect(painted(pm2).locator('.hljs-attr')).toHaveText('PORT')
  await page.keyboard.press('Escape')

  await openConfig('环境变量')
  await textShortcut.click()
  await page.setViewportSize({ width: 390, height: 760 })
  const env = filePane.getByRole('textbox', { name: '编辑 .env' })
  await expect(painted(env).locator('.hljs-attr')).toHaveText('PORT')
  await expect(painted(env).locator('.hljs-comment')).toHaveText('# Local configuration')
  const longEnv = `TOKEN=${'a'.repeat(400)}\n${'PORT=17117\n'.repeat(30)}`
  await env.fill(longEnv)
  expect(await page.evaluate(() => JSON.stringify(localStorage)))
    .not.toContain('TOKEN=' + 'a'.repeat(400))
  await saveSource()
  await expect.poll(() => sourceFiles.get('.env')).toBe(longEnv)
  const geometry = await env.evaluate(input => {
    const textarea = input as HTMLTextAreaElement
    const layer = textarea.parentElement!.querySelector('pre')!
    return {
      input: textarea.clientWidth,
      paint: layer.clientWidth,
      inputHeight: textarea.scrollHeight,
      paintHeight: layer.scrollHeight
    }
  })
  expect(geometry.paint).toBe(geometry.input)
  expect(Math.abs(geometry.paintHeight - geometry.inputHeight)).toBeLessThanOrEqual(2)
})
