import { lazy, type ComponentProps } from 'react'
import { DeferredPanel } from '../../components/DeferredPanel'

const SystemPluginCenterContent = lazy(() =>
  import('../plugin/SystemPluginCenter').then(m => ({
    default: m.SystemPluginCenter
  }))
)

export function SystemPluginCenter(
  props: ComponentProps<typeof SystemPluginCenterContent>
) {
  return (
    <DeferredPanel label="系统插件">
      <SystemPluginCenterContent {...props} />
    </DeferredPanel>
  )
}

const BackpackPanelContent = lazy(() =>
  import('../plugin/BackpackPanel').then(m => ({ default: m.BackpackPanel }))
)

export function BackpackPanel(
  props: ComponentProps<typeof BackpackPanelContent>
) {
  return (
    <DeferredPanel label="背包">
      <BackpackPanelContent {...props} />
    </DeferredPanel>
  )
}
