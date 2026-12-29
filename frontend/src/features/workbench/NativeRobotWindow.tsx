import { RefreshButton } from '../../components/RefreshButton'
import { Button } from '../../components/Button'
import { DesktopWindow } from '../../components/DesktopWindow'
import { SidebarWindow } from '../../components/SidebarWindow'
import { useSetupPluginsQuery } from '../../store/workspaceApi'
import { OperationTasksPage } from '../../components/OperationTasksPage'
import {
  TestCenterWindow,
  LiveChatWindow
} from '../../components/WorkbenchChatWindows'
import {
  MiniBrowserWindow,
  NativeBrowserWindow,
  NativePM2ProcessesWindow,
  NativeEnvironment
} from '../../components/NativeTools'
import { SetupPluginCenter } from '../../components/SetupPluginCenter'
import {
  type RobotWindowName,
  closeNativeRobotWindow,
  nativeRobotWindowProps
} from '../../components/dashboardWindowUtils'
import { SystemPluginCenter } from './PluginPanels'
import { TerminalPanel, PM2LogsPanel, ReadonlyConsole } from './WorkbenchPanels'
import {
  systemFeatureLabel,
  type SystemWindowName,
  openNativePlugin,
  browserOpenCommand,
  browserCloseCommand,
  sendNativeBrowserCommand,
  openNativeRobotApp
} from './workbenchHelpers'

export function NativeRobotWindow({
  name
}: {
  name: RobotWindowName | SystemWindowName
}) {
  const query = new URLSearchParams(window.location.search)
  const root = query.get('root') ?? ''
  const missingTarget = (
    <div className="grid h-full place-content-center justify-items-center gap-3 p-4">
      <p role="alert">无法打开目标，请返回工作台重新选择机器人。</p>
      <Button onClick={closeNativeRobotWindow}>关闭窗口</Button>
    </div>
  )
  if (
    !root.trim() &&
    ['terminal', 'test', 'live', 'pm2-logs', 'pm2-processes'].includes(name)
  )
    return missingTarget
  if (name === 'terminal') {
    return <TerminalPanel native root={root} onClose={closeNativeRobotWindow} />
  }
  if (name === 'pm2-logs') {
    return <PM2LogsPanel {...nativeRobotWindowProps} root={root} />
  }
  if (name === 'foreground-logs') {
    const taskName = query.get('taskName')
    return (
      <ReadonlyConsole
        {...nativeRobotWindowProps}
        root={root}
        taskId={query.get('taskId') ?? undefined}
        logTitle={taskName ? taskName + ' 日志' : '前台日志'}
        onOpenService={value => {
          if (!openNativeRobotApp(value))
            void fetch('/api/v1/browser/external/open', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: value })
            })
        }}
      />
    )
  }
  if (name === 'test')
    return <TestCenterWindow {...nativeRobotWindowProps} root={root} />
  if (name === 'live')
    return <LiveChatWindow {...nativeRobotWindowProps} root={root} />
  if (name === 'pm2-processes') return <NativePM2ProcessesWindow root={root} />
  if (name === 'browser') return <NativeBrowserWindow />
  if (name !== 'robot-app')
    return (
      <NativeSystemWindow
        name={name}
        root={root}
        pluginID={query.get('id') ?? ''}
        taskId={query.get('taskId') ?? undefined}
      />
    )
  const path = query.get('path') ?? ''
  if (!/^\/api\/v1\/robot\/(app|webview)\/[\w-]+\//.test(path))
    return missingTarget
  return (
    <MiniBrowserWindow
      {...nativeRobotWindowProps}
      browserCommand={{
        id: 'native-robot-app',
        kind: 'open',
        source: 'workbench',
        url: path,
        newTab: true
      }}
      onCommandConsumed={() => {}}
    />
  )
}

function NativeSystemWindow({
  name,
  root,
  pluginID,
  taskId
}: {
  name: Exclude<SystemWindowName, 'browser'>
  root: string
  pluginID: string
  taskId?: string
}) {
  const { data, isFetching, isError, refetch } = useSetupPluginsQuery(
    undefined,
    {
      skip: name !== 'plugins' && name !== 'plugin',
      refetchOnMountOrArgChange: true
    }
  )
  const plugins = Array.isArray(data) ? data : []
  const plugin = plugins.find(item => item.id === pluginID)
  const title =
    name === 'plugin'
      ? (plugin?.name ?? '插件页面')
      : systemFeatureLabel(name, plugins)
  const props = {
    ...nativeRobotWindowProps,
    id: `system:${name}`,
    title,
    icon: null
  }
  if (name === 'plugin') {
    return (
      <DesktopWindow {...props}>
        {plugin ? (
          <SetupPluginCenter
            plugin={plugin}
            onOpenBrowserTab={(url, tabID) =>
              sendNativeBrowserCommand(browserOpenCommand(url, tabID, true))
            }
            onCloseBrowserTab={tabID =>
              sendNativeBrowserCommand(browserCloseCommand(tabID))
            }
          />
        ) : (
          <div className="p-4 text-sm" role={isFetching ? 'status' : 'alert'}>
            {isFetching
              ? '正在加载插件…'
              : isError
                ? '无法读取插件列表。'
                : '找不到该插件。'}
            {!isFetching && (
              <RefreshButton
                label="重新读取插件"
                onClick={() => void refetch()}
              />
            )}
          </div>
        )}
      </DesktopWindow>
    )
  }
  return (
    <SidebarWindow {...props} sidebarAriaLabel="系统功能">
      {name === 'tasks' && (
        <OperationTasksPage root={root} initialTaskId={taskId} sidebarLayout />
      )}
      {name === 'environment' && <NativeEnvironment />}
      {name === 'plugins' && (
        <SystemPluginCenter
          plugins={plugins}
          pluginsLoading={isFetching}
          sidebarLayout
          onOpen={openNativePlugin}
          onRefresh={() => void refetch()}
        />
      )}
    </SidebarWindow>
  )
}
