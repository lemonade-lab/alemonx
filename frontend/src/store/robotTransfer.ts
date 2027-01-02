export type Plan = {
  allowed: boolean
  advice: string
  current: string
  target: string
  changes?: Array<{
    group: string
    name: string
    action: string
    before?: string
    after?: string
  }>
  changeCount?: number
  changedFiles?: number
  sensitiveFiles?: number
  sourceCommit?: string
  syncDependencies?: boolean
  migrations?: string[]
  dataFiles?: string[]
  manualFiles?: string[]
}

export async function transfer<T>(
  action: string,
  params: Record<string, string>,
  file?: File
): Promise<T> {
  const q = new URLSearchParams({ ...params, action })
  const response = await fetch('/api/v1/robot/transfer?' + q, {
    method: 'POST',
    headers: { 'X-ALX-Transfer': '1' },
    body: file
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || '操作失败，请检查迁移包和目录')
  }
  if (action === 'download') return (await response.blob()) as T
  return response.json()
}

export function preflight(root: string, name: string) {
  return transfer<Plan>('preflight', { root, package: name })
}

export function reviewUpdate(name: string, plan: Plan) {
  const migration = !!plan.migrations?.length
  if (migration && !window.confirm([
    name + ' 包含数据迁移脚本',
    ...(plan.migrations || []),
    plan.syncDependencies ? '更新时会自动安装工作区依赖。' : '',
    '更新前会备份项目，但不包含 SQLite 和外部数据库。回退代码不能撤销数据迁移。',
    '已另行备份数据库，确认继续更新？'
  ].filter(Boolean).join('\n'))) return
  return { name, from: plan.sourceCommit || plan.current, target: plan.target, migration }
}
