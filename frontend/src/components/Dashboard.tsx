import {
  PM2ProcessesPanel,
  MiniBrowserWindow
} from '../features/workbench/DeferredTools'
import { Settings, X } from './icons'
import { Button } from './Button'
import { dataNavigation } from './data/dataNavigation'
import { setDataTab } from '../store/dataStore'
import { HostUiToasts } from './PluginHostUi'
import { Modal } from './Modal'
import { DesktopWindow } from './DesktopWindow'
import { DeferredPanel } from './DeferredPanel'
import { SidebarWindow } from './SidebarWindow'
import { setProject as setGuideProject } from '../store/guideStore'
import { InvalidDirectoryDialog } from './InvalidWorkspace'
import { TestCenterWindow, LiveChatWindow } from './WorkbenchChatWindows'
import { ServiceWebviewWindow } from './ServiceWebviewWindow'
import { openNativeRobotTool } from './dashboardWindowUtils'
import { useWorkbenchSession } from '../features/workbench/useWorkbenchSession'
import { useWorkbenchTools } from '../features/workbench/useWorkbenchTools'
import { useRobotActions } from '../features/robot/useRobotActions'
import { useWorkbenchEvents } from '../features/workbench/useWorkbenchEvents'
import { useRobotOperations } from '../features/robot/useRobotOperations'
import { useWorkbenchContent } from '../features/workbench/useWorkbenchContent'
import { robotAppToken } from '../lib/robotPaths'
import {
  PM2LogsPanel,
  ReadonlyConsole
} from '../features/workbench/WorkbenchPanels'
import {
  type SystemFeature,
  type FloatingWindowID,
  type Props,
  systemFeatureLabel
} from '../features/workbench/workbenchHelpers'

import { WorkbenchBody } from './WorkbenchBody'
function usesSystemFeatureSidebar(feature: SystemFeature) {
  return ['plugins', 'tasks', 'environment', 'data'].includes(feature)
}
export function Dashboard({
  initialRobots,
  report,
  checking,
  error,
  defaultPage,
  onCreateRobot,
  onOpenGuide,
  guide,
  onOpenSettings,
  onMinimizeSettings,
  onClearError,
  onCheck,
  onFix
}: Props) {
  const workbenchSession = useWorkbenchSession({ guide, initialRobots })
  const workbenchTools = useWorkbenchTools(workbenchSession)
  const robotActions = useRobotActions(workbenchSession, workbenchTools, {
    defaultPage
  })
  useWorkbenchEvents(workbenchSession, { report, checking, onCheck })
  const robotOperations = useRobotOperations(
    workbenchSession,
    robotActions,
    workbenchTools
  )
  const workbenchContent = useWorkbenchContent(
    workbenchSession,
    workbenchTools,
    robotOperations,
    robotActions,
    {
      report,
      checking,
      onCheck,
      onFix,
      onCreateRobot,
      onMinimizeSettings,
      guide,
      onOpenGuide
    }
  )
  const {
    operationNotices,
    loginDialog,
    root,
    systemWindows,
    setSystemFeature,
    testContentOpen,
    testMinimized,
    windowLayers,
    activateFloatingWindow,
    setTestMinimized,
    setTestContentOpen,
    liveContentOpen,
    liveMinimized,
    setLiveMinimized,
    setLiveContentOpen,
    foregroundLogsOpen,
    foregroundLogsMinimized,
    markUserNavigation,
    setPage,
    setSection,
    configContent,
    loadAppPort,
    setForegroundLogsMinimized,
    setForegroundLogsOpen,
    serviceWebview,
    serviceWebviewMinimized,
    setServiceWebviewMinimized,
    setServiceWebview,
    pm2LogsMounted,
    pm2LogsOpen,
    pm2LogsMinimized,
    setPM2LogsMinimized,
    setPM2LogsOpen,
    pm2ProcessesOpen,
    pm2ProcessesMinimized,
    openPM2Logs,
    refetchPM2Status,
    setPM2ProcessesMinimized,
    setPM2ProcessesOpen,
    browserHomeVersion,
    browserRequestedURL,
    setBrowserRequestedURL,
    setSystemWindows,
    setSystemWindowFeature,
    setupPlugins,
    dataTab,
    invalidDirectory,
    setInvalidDirectory
  } = workbenchSession
  const { dismissOperationNotice, stopLoginRobot } = robotActions
  const {
    openOperationTask,
    closeTemporaryContentPage,
    selectSystemFeature,
    openWorkbenchBrowserPage,
    openMiniBrowser,
    closeSystemWindow
  } = workbenchTools
  const { systemWindowContent } = workbenchContent
  const { api, setMasterAuthorization } = robotOperations
  return (
    <>
      <HostUiToasts
        toasts={operationNotices}
        onDismiss={dismissOperationNotice}
        onAction={toast => {
          if (toast.taskRoot === undefined) return
          openOperationTask(toast.taskRoot, toast.id)
          dismissOperationNotice(toast.id)
        }}
      />
      <Modal
        open={Boolean(loginDialog)}
        ariaLabel="机器人扫码登录"
        onClose={() => void stopLoginRobot()}
      >
        {loginDialog && (
          <section
            className="modal-surface grid w-full max-w-sm gap-4"
            onMouseDown={event => event.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="m-0 text-base font-semibold text-ink-950">
                  扫码登录机器人
                </h2>
                <p className="m-0 mt-1 text-xs text-slate-500">
                  {loginDialog.platform}
                </p>
              </div>
              <Button
                variant="icon"
                onClick={() => void stopLoginRobot()}
                aria-label="停止机器人并关闭扫码登录"
              >
                <X className="size-4" />
              </Button>
            </header>
            <div className="grid justify-items-center gap-3">
              <img
                key={loginDialog.loginId + loginDialog.qrURL}
                src={loginDialog.qrURL}
                alt="扫码登录二维码"
                className="size-64 rounded-lg border border-slate-200 bg-white p-2"
              />
              <p className="m-0 text-center text-sm font-medium text-slate-700">
                {loginDialog.refreshed
                  ? '二维码已刷新，请重新扫码'
                  : '请使用手机扫码完成登录'}
              </p>
            </div>
            <footer className="flex flex-wrap gap-2">
              <Button
                className="min-w-0 flex-1"
                onClick={() =>
                  void navigator.clipboard?.writeText(loginDialog.challengeURL)
                }
              >
                复制登录链接
              </Button>
              <Button variant="secondary" onClick={() => void stopLoginRobot()}>
                停止机器人
              </Button>
            </footer>
          </section>
        )}
      </Modal>
      <WorkbenchBody
        error={error}
        guide={guide}
        onOpenSettings={onOpenSettings}
        onClearError={onClearError}
        workbenchSession={workbenchSession}
        robotActions={robotActions}
        workbenchTools={workbenchTools}
        workbenchContent={workbenchContent}
        robotOperations={robotOperations}
      />
      {testContentOpen && (
        <TestCenterWindow
          root={root}
          minimized={testMinimized}
          zIndex={windowLayers.test}
          onActivate={() => activateFloatingWindow('test')}
          onMinimize={() => setTestMinimized(true)}
          onClose={() => {
            setTestContentOpen(false)
            setTestMinimized(false)
            // 关闭仅断开测试台界面与 WebSocket；测试服务与机器人运行状态
            // 由用户在运行控制中显式管理，不能随窗口生命周期被停止。
          }}
        />
      )}
      {liveContentOpen && (
        <LiveChatWindow
          root={root}
          minimized={liveMinimized}
          zIndex={windowLayers.live}
          onActivate={() => activateFloatingWindow('live')}
          onMinimize={() => setLiveMinimized(true)}
          onClose={() => {
            setLiveContentOpen(false)
            setLiveMinimized(false)
          }}
        />
      )}
      {foregroundLogsOpen && (
        <DeferredPanel label="前台日志">
          <ReadonlyConsole
            open
            minimized={foregroundLogsMinimized}
            root={root}
            zIndex={windowLayers.foregroundLogs}
            onOpenRuntime={() => {
              markUserNavigation()
              closeTemporaryContentPage()
              setSystemFeature(null)
              setPage('robot')
              setSection('runtime')
            }}
            onOpenConfig={() => {
              markUserNavigation()
              closeTemporaryContentPage()
              setSystemFeature(null)
              setPage('robot')
              setSection('config')
            }}
            onOpenEnvironment={() => selectSystemFeature('environment')}
            configContent={configContent}
            onToggleMasterAuthorization={(userID, currentlyAuthorized) =>
              void setMasterAuthorization(userID, currentlyAuthorized)
            }
            onOpenService={url => {
              void (async () => {
                let src = url
                let isWorkbenchPage = false
                try {
                  const service = new URL(url)
                  const configured = await loadAppPort(root, true).unwrap()
                  const servicePort = Number(
                    service.port || (service.protocol === 'https:' ? 443 : 80)
                  )
                  if (
                    configured.configured &&
                    servicePort === configured.port
                  ) {
                    const path = `${service.pathname}${service.search}${service.hash}`
                    src = `/api/v1/robot/app/${robotAppToken(root)}${path}`
                    isWorkbenchPage = true
                  }
                } catch {
                  // 非当前机器人应用端口继续直接嵌入；跨源服务仍可刷新。
                }
                // A service link from the smart log is an explicit external
                // preview. Preserve the user's current browser page and open it
                // in its own tab, just like a browser's "open service" action.
                if (isWorkbenchPage) openWorkbenchBrowserPage(src)
                else openMiniBrowser(src, undefined, true)
              })()
            }}
            onActivate={() => activateFloatingWindow('foregroundLogs')}
            onMinimize={() => setForegroundLogsMinimized(true)}
            onClose={() => {
              setForegroundLogsOpen(false)
              setForegroundLogsMinimized(false)
            }}
          />
        </DeferredPanel>
      )}
      {serviceWebview && (
        <ServiceWebviewWindow
          service={serviceWebview}
          minimized={serviceWebviewMinimized}
          zIndex={windowLayers.serviceWebview}
          onActivate={() => activateFloatingWindow('serviceWebview')}
          onMinimize={() => setServiceWebviewMinimized(value => !value)}
          onClose={() => {
            setServiceWebview(null)
            setServiceWebviewMinimized(false)
          }}
        />
      )}
      {pm2LogsMounted && (
        <DeferredPanel label="PM2 日志">
          <PM2LogsPanel
            key={`pm2-logs:${root}`}
            open={pm2LogsOpen}
            minimized={pm2LogsMinimized}
            root={root}
            zIndex={windowLayers.pm2Logs}
            onActivate={() => activateFloatingWindow('pm2Logs')}
            onMinimize={() => setPM2LogsMinimized(true)}
            onClose={() => {
              setPM2LogsOpen(false)
              setPM2LogsMinimized(false)
            }}
          />
        </DeferredPanel>
      )}
      <PM2ProcessesPanel
        open={pm2ProcessesOpen}
        minimized={pm2ProcessesMinimized}
        root={root}
        zIndex={windowLayers.pm2Status}
        onOpenLogs={() => {
          if (openNativeRobotTool('pm2-logs', root)) return
          openPM2Logs()
          setPM2LogsMinimized(false)
          activateFloatingWindow('pm2Logs')
        }}
        onRun={async (action, message) => {
          const success = await api('POST', {
            root,
            action,
            ...(message ? { message } : {})
          })
          if (success) await refetchPM2Status()
          return success
        }}
        onActivate={() => activateFloatingWindow('pm2Status')}
        onMinimize={() => setPM2ProcessesMinimized(true)}
        onClose={() => {
          setPM2ProcessesOpen(false)
          setPM2ProcessesMinimized(false)
        }}
      />
      {Object.entries(systemWindows).map(([feature, state], index) => {
        const windowID: FloatingWindowID = `system:${feature}`
        const zIndex = windowLayers[windowID] ?? 107
        const offset = (index % 6) * 28
        if (feature === 'browser') {
          return (
            <DeferredPanel
              label="浏览器"
              key={`${feature}-${browserHomeVersion}`}
            >
              <MiniBrowserWindow
                minimized={state.minimized}
                browserCommand={browserRequestedURL}
                onCommandConsumed={id =>
                  setBrowserRequestedURL(current =>
                    current?.id === id ? null : current
                  )
                }
                zIndex={zIndex}
                onClose={() => closeSystemWindow(feature)}
                onMinimize={() =>
                  setSystemWindows(current => ({
                    ...current,
                    [feature]: { minimized: true }
                  }))
                }
                onActivate={() => {
                  setSystemWindowFeature(feature)
                  activateFloatingWindow(windowID)
                }}
              />
            </DeferredPanel>
          )
        }
        if (usesSystemFeatureSidebar(feature)) {
          return (
            <SidebarWindow
              id={`system:${feature}`}
              key={feature}
              open
              minimized={state.minimized}
              title={systemFeatureLabel(feature, setupPlugins)}
              icon={
                <Settings className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
              }
              sidebarAriaLabel={feature === 'data' ? '数据导航' : '系统功能'}
              items={feature === 'data' ? dataNavigation : undefined}
              activeItem={feature === 'data' ? dataTab : undefined}
              onActiveItemChange={
                feature === 'data' ? item => setDataTab(item) : undefined
              }
              onClose={() => closeSystemWindow(feature)}
              onMinimize={() =>
                setSystemWindows(current => ({
                  ...current,
                  [feature]: { minimized: true }
                }))
              }
              zIndex={zIndex}
              onActivate={() => {
                setSystemWindowFeature(feature)
                activateFloatingWindow(windowID)
              }}
              initialPosition={{ left: 216 + offset, top: 200 + offset }}
              width={1080}
              height={720}
            >
              {systemWindowContent(feature, true)}
            </SidebarWindow>
          )
        }
        return (
          <DesktopWindow
            id={`system:${feature}`}
            key={feature}
            open
            minimized={state.minimized}
            title={systemFeatureLabel(feature, setupPlugins)}
            subtitle=""
            icon={
              <Settings className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
            }
            onClose={() => closeSystemWindow(feature)}
            onMinimize={() =>
              setSystemWindows(current => ({
                ...current,
                [feature]: { minimized: true }
              }))
            }
            zIndex={zIndex}
            onActivate={() => {
              setSystemWindowFeature(feature)
              activateFloatingWindow(windowID)
            }}
            initialPosition={{ left: 216 + offset, top: 200 + offset }}
            width={1080}
            height={720}
          >
            <div className="min-h-0 overflow-auto">
              {systemWindowContent(feature)}
            </div>
          </DesktopWindow>
        )
      })}
      {invalidDirectory && (
        <InvalidDirectoryDialog
          path={invalidDirectory}
          onClose={() => setInvalidDirectory('')}
          onCreate={() => {
            setGuideProject({
              destinationMode: 'custom',
              destination: invalidDirectory
            })
            setInvalidDirectory('')
            onOpenGuide()
          }}
        />
      )}
    </>
  )
}
export { DirectoryPicker } from '../features/workbench/DeferredTools'
export { AppEmbed } from '../features/robot/RobotAppWindow'
export { NativeRobotWindow } from '../features/workbench/DeferredTools'
export { FloatingWindow } from '../features/workbench/FloatingWindow'
export { BackpackPanel } from '../features/workbench/PluginPanels'
