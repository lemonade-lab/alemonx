export function isWorkbenchBrowserPageURL(value: string) {
  try {
    const target = new URL(value, window.location.origin)
    return (
      target.origin === window.location.origin &&
      (target.pathname.startsWith('/api/v1/robot/') ||
        target.pathname.startsWith('/api/v1/services/'))
    )
  } catch {
    return false
  }
}

export const browserProxyMount = '/api/v1/browser/http/'

// Only the workbench's own mount represents a proxied HTTP origin.
export function browserProxyTarget(value: string): URL | null {
  if (!value.startsWith(browserProxyMount) && !/^https?:\/\//i.test(value))
    return null
  let proxy: URL
  try {
    proxy = new URL(value, window.location.origin)
  } catch {
    return null
  }
  if (
    proxy.origin !== window.location.origin ||
    !proxy.pathname.startsWith(browserProxyMount)
  ) return null

  const path = proxy.pathname.slice(browserProxyMount.length)
  const slash = path.indexOf('/')
  const token = path.slice(0, slash)
  try {
    if (slash < 1 || !/^[\w-]+$/.test(token)) throw new Error()
    const decoded = window.atob(token.replace(/-/g, '+').replace(/_/g, '/'))
    const target = new URL(decoded)
    if (
      target.protocol !== 'http:' ||
      target.username ||
      target.password ||
      !/^http:\/\/[^/?#]+$/i.test(decoded)
    )
      throw new Error()
    target.pathname = path.slice(slash)
    target.search = proxy.search
    target.hash = proxy.hash
    return target
  } catch {
    throw new Error('内网浏览器代理地址无效。')
  }
}
