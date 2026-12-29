import type { RobotList } from '../../lib/workspaceRobots'
import type { BrowserCommand } from '../../components/MiniBrowserWindow'
import { type ReactNode } from 'react'
import { createRandomID } from '../../lib/randomId'
import {
  ArrowRightLeft,
  Cable,
  CheckCircle2,
  ClipboardList,
  Database,
  Globe,
  Globe2,
  Network,
  Plug,
  Radio,
  Route,
  Shield,
  Waypoints,
  Wifi,
  type WorkbenchIcon
} from '../../components/icons'
import { isWorkbenchBrowserPageURL } from '../../lib/workbenchBrowserAddress'
import {
  openNativeWindow,
  type AuxiliaryWindowName
} from '../../components/nativeWindow'
import type { SettingsSection } from '../../components/settingsSections'
import { type SetupPlugin } from '../../store/workspaceApi'
import { type Check } from '../../components/dashboardProjectUtils'
import { type RobotWindowName } from '../../components/dashboardWindowUtils'

export type SystemFeature = string
export type SystemWindowState = { minimized: boolean }
export type AuxiliaryTool = 'directory' | 'git'

export type FloatingWindowID =
  | 'foregroundLogs'
  | 'serviceWebview'
  | 'app'
  | 'test'
  | 'live'
  | 'pm2Logs'
  | 'pm2Status'
  | `system:${string}`
export type Props = {
  initialRobots?: Promise<RobotList>
  report: { checks: Check[]; container?: boolean } | null
  checking: boolean
  error: string
  defaultPage: string
  onCreateRobot: () => void
  onOpenGuide: () => void
  guide?: {
    renderContent: (
      stepsTarget: HTMLDivElement | null,
      progressTarget: HTMLDivElement | null,
      onStepSelect: () => void
    ) => ReactNode
    onClose: () => void
  }
  onOpenSettings: (section?: SettingsSection) => void
  onMinimizeSettings: () => void
  onClearError: () => void
  onCheck: () => void
  onFix: (check: Check) => void
  onSelect?: (id: string) => void
}

export const coreFeatureCatalog: Array<{
  id: SystemFeature
  label: string
  icon: ReactNode
  experimental?: boolean
}> = [
  { id: 'plugins', label: '插件', icon: <Plug /> },
  { id: 'browser', label: '浏览', icon: <Globe2 /> },
  { id: 'data', label: '数据', icon: <Database />, experimental: true },
  { id: 'tasks', label: '任务', icon: <ClipboardList /> },
  { id: 'environment', label: '环境检查', icon: <CheckCircle2 /> }
]

export function systemFeatureLabel(
  feature: SystemFeature,
  plugins: SetupPlugin[]
) {
  return (
    plugins.find(item => feature === `setup:${item.id}`)?.name ??
    coreFeatureCatalog.find(item => item.id === feature)?.label ??
    '系统功能'
  )
}

const setupPluginIconMap: Record<string, WorkbenchIcon> = {
  network: Network,
  forward: ArrowRightLeft,
  forwarding: ArrowRightLeft,
  interface: Radio,
  lan: Radio,
  wifi: Wifi,
  route: Route,
  dns: Globe,
  mirror: Globe,
  proxy: Globe,
  firewall: Shield,
  shield: Shield,
  port: Cable,
  traffic: Waypoints
}

export function setupPluginIcon(icon?: string) {
  const Icon = icon ? setupPluginIconMap[icon] : undefined
  if (Icon) return <Icon />
  if (icon && icon.length === 1)
    return <span className="inline-block leading-none">{icon}</span>
  return <Plug />
}

export function isMissingConfigValue(value: unknown) {
  if (value === undefined || value === null) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object') return Object.keys(value).length === 0
  return false
}

export function needsGitHTTPSAuthorization(message: string) {
  return /could not read username|terminal prompts disabled|authentication failed|http basic: access denied|could not read password/i.test(
    message
  )
}
export type SystemWindowName = Exclude<
  AuxiliaryWindowName,
  RobotWindowName | 'settings' | 'data'
>

export function openNativePlugin(id: string) {
  return openNativeWindow('plugin', new URLSearchParams({ id }).toString())
}

export function browserOpenCommand(
  url: string,
  tabID?: string,
  newTab = false
): BrowserCommand {
  return {
    id: createRandomID(),
    kind: 'open',
    source: isWorkbenchBrowserPageURL(url) ? 'workbench' : 'address',
    url,
    tabID,
    newTab
  }
}

export function browserCloseCommand(tabID: string): BrowserCommand {
  return { id: createRandomID(), kind: 'close', tabID }
}

export function sendNativeBrowserCommand(command: BrowserCommand) {
  return openNativeWindow('browser', JSON.stringify(command))
}

export function openNativeRobotApp(path: string) {
  if (!/^\/api\/v1\/robot\/(app|webview)\/[\w-]+\//.test(path)) return false
  return openNativeWindow('robot-app', new URLSearchParams({ path }).toString())
}
