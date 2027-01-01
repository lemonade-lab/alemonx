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
