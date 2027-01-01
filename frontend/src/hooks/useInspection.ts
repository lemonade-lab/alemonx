import { useEffect, useState } from 'react'

type Inspection = {
  configState: 'read' | 'pending' | 'unknown'
  restartKeys?: string[]
  plugins?: { name: string; enabled: boolean; status: string }[]
}
const eventName = 'robot-config-saved'
export function configSaved(root: string) {
  window.dispatchEvent(new CustomEvent(eventName, { detail: root }))
}

export function useInspection(root?: string) {
  const [result, setResult] = useState<{ root: string; data: Inspection }>()
  useEffect(() => {
    if (!root) return
    let timer: number
    let active: AbortController | undefined
    const url =
      '/api/v1/robot/journey?' + new URLSearchParams({ root, inspect: '1' })
    async function check() {
      window.clearTimeout(timer)
      active?.abort()
      const controller = new AbortController()
      active = controller
      let data: Inspection = { configState: 'unknown' }
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (response.ok) data = await response.json()
      } catch {
        // Older or disconnected robots may have no inspection endpoint.
      }
      if (controller.signal.aborted || !root) return
      setResult({ root, data })
      timer = window.setTimeout(
        check,
        data.configState === 'pending' ? 2000 : 15000
      )
    }
    function saved(event: Event) {
      if ((event as CustomEvent).detail !== root) return
      active?.abort()
      window.clearTimeout(timer)
      setResult(undefined)
      timer = window.setTimeout(check, 500)
    }
    window.addEventListener(eventName, saved)
    void check()
    return () => {
      active?.abort()
      window.clearTimeout(timer)
      window.removeEventListener(eventName, saved)
    }
  }, [root])
  return result && result.root === root ? result.data : undefined
}

const labels: Record<string, string> = {
  ready: '已加载',
  loading: '加载中',
  failed: '加载失败，请检查运行日志',
  disposed: '已卸载',
  discovered: '已发现，尚未加载'
}
export function pluginState(data: Inspection | undefined, name: string) {
  if (!data) return '正在检查运行状态…'
  if (!data.plugins) return '未获取加载状态'
  const plugin = data.plugins.find(item => item.name === name)
  if (!plugin) return '未在实例中发现'
  return plugin.enabled
    ? (labels[plugin.status] ?? '加载状态未知')
    : '实例中未启用'
}
