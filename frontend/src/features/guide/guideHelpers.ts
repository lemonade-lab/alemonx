export const capabilityLabels: Record<string, string> = {
  bubble: '气泡服务',
  database: '数据存储',
  discord: 'Discord',
  onebot: 'OneBot',
  qqbot: 'QQ Bot'
}

// Keep only the opaque retry token in this tab. The server verifies the
// account, original options, directory identity and package manifest again.
export function installRetry(configKey: string, token?: string) {
  const key = 'alx:install:' + configKey
  try {
    if (token === undefined) return sessionStorage.getItem(key) || undefined
    if (token) sessionStorage.setItem(key, token)
    else sessionStorage.removeItem(key)
  } catch {
    // Embedded browsers may disable storage. In-memory retry still works.
  }
}
