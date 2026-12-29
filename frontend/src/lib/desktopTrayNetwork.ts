import { invalidate } from '../store/queryClient'
import { bridge } from '../components/nativeWindow'
import { networkError } from '../components/network/networkSettings'
import {
  desktopNetworkSaved,
  type SystemNetworkMode,
  type SystemNetworkSettings
} from '../store/api/contracts'
import {
  systemNetworkEndpoint,
  saveSystemNetworkEndpoint
} from '../store/api/system'

export function connectDesktopTrayNetwork(isWorkbench: boolean) {
  const channel = new BroadcastChannel(desktopNetworkSaved)
  channel.onmessage = () => {
    invalidate(['SystemNetwork'])
    if (isWorkbench) void refresh()
  }
  if (!isWorkbench) return

  let saving = false
  let refreshSequence = 0
  const read = () => systemNetworkEndpoint.fetch(undefined)
  const publish = (settings?: SystemNetworkSettings, error = '') => {
    const available = settings?.version === 2 && !settings.migration?.pending
    bridge?.postMessage(
      `alx:tray-network:${JSON.stringify({
        mode: available ? settings.mode : '',
        proxyConfigured: available && !!settings.proxy.url,
        error
      })}`
    )
  }

  async function refresh() {
    if (saving) return
    const sequence = ++refreshSequence
    const settings = await read().catch(() => undefined)
    if (sequence === refreshSequence) publish(settings)
  }

  async function selectMode(mode: SystemNetworkMode) {
    if (saving) return
    saving = true
    ++refreshSequence
    let settings: SystemNetworkSettings | undefined
    let error = ''
    try {
      settings = await read()
      if (settings.version !== 2 || settings.migration?.pending)
        throw new Error('请先在网络设置中确认配置迁移。')
      if (mode === 'proxy' && !settings.proxy.url)
        throw new Error('请先在网络设置中配置代理地址。')
      if (mode !== settings.mode) {
        settings = await saveSystemNetworkEndpoint.execute({
          ...settings,
          mode
        })
      }
    } catch (reason) {
      error = networkError(reason)
      settings = await read().catch(() => undefined)
    } finally {
      saving = false
    }
    publish(settings, error)
  }

  window.addEventListener('alx:tray-network-select', event => {
    const mode: unknown = (event as CustomEvent<unknown>).detail
    if (mode === 'auto' || mode === 'direct' || mode === 'proxy')
      void selectMode(mode)
  })
  window.addEventListener(desktopNetworkSaved, refresh)
  window.addEventListener('alx:auth-changed', refresh)
  window.addEventListener('focus', refresh)
  void refresh()
}
