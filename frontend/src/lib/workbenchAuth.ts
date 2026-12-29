export type AuthStatus = {
  enabled: boolean
  authenticated: boolean
  superAdmin?: boolean
  account?: string
  githubLogin?: string
}

export async function authRequest(path: string, init?: RequestInit) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (init?.signal?.aborted) abort()
  else init?.signal?.addEventListener('abort', abort, { once: true })
  const timer = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`/api/v1/auth/${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      signal: controller.signal
    })
    const data = (await response.json()) as AuthStatus & { error?: string }
    if (!response.ok) throw new Error(data.error || '身份认证操作未完成。')
    return data
  } finally {
    window.clearTimeout(timer)
    init?.signal?.removeEventListener('abort', abort)
  }
}

export function readAuthStatus() {
  return authRequest('status')
}

// Both direct fetch calls and TanStack Query use the workbench session.
export function watchSession(onExpired: () => void) {
  let active = true
  let checking = false
  const check = async () => {
    if (!active || checking || document.hidden) return
    checking = true
    try {
      const status = await readAuthStatus()
      if (active && status.enabled && !status.authenticated) onExpired()
    } catch {
      // A network failure alone does not invalidate the session.
    } finally {
      checking = false
    }
  }
  const original = window.fetch
  const monitored: typeof fetch = async (input, init) => {
    const response = await original.call(window, input, init)
    if (response.status === 401) {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.href
      )
      if (
        url.origin === location.origin &&
        url.pathname.startsWith('/api/v1/') &&
        url.pathname !== '/api/v1/auth/status'
      )
        void check()
    }
    return response
  }
  window.fetch = monitored
  const timer = window.setInterval(check, 60000)
  window.addEventListener('focus', check)
  document.addEventListener('visibilitychange', check)
  return () => {
    active = false
    if (window.fetch === monitored) window.fetch = original
    window.clearInterval(timer)
    window.removeEventListener('focus', check)
    document.removeEventListener('visibilitychange', check)
  }
}
