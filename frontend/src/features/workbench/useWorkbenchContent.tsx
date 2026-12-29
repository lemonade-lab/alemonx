import {
  RobotConfigForm,
  NpmrcConfigForm,
  EnvConfigForm,
  RuntimePanel,
  AccountManagementPage,
  OperationTasksPage,
  EnvironmentPage,
  SetupPluginCenter,
  ProjectExtensionConfigsPanel
} from './DeferredTools'
import { WorkbenchQuickActions } from '../../components/WorkbenchQuickActions'
import { type WorkbenchToolAction } from '../../components/WorkbenchToolRail'
import { Suspense, type ReactNode } from 'react'
import cn from 'classnames'
import {
  AlertTriangle,
  Activity,
  CircleQuestionMark,
  Loader2,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  MessageSquare,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PanelsTopLeft,
  Settings,
  Terminal
} from '../../components/icons'
import { Button } from '../../components/Button'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { OpenTextFileButton } from '../../components/OpenTextFileButton'
import { WorkspaceWelcome } from '../../components/WorkspaceWelcome'
import { bridge, desktopPlatform } from '../../components/nativeWindow'
import { WorkbenchDragRegion } from '../../components/WorkbenchHeader'
import { WorkbenchTools } from '../../components/WorkbenchTools'
import { DeferredPanel } from '../../components/DeferredPanel'
import { ControlCard } from '../../components/ControlCard'
import { InvalidWorkspace } from '../../components/InvalidWorkspace'
import { openNativeRobotTool } from '../../components/dashboardWindowUtils'
import { useWorkbenchSession } from './useWorkbenchSession'
import { useWorkbenchTools } from './useWorkbenchTools'
import { useRobotActions } from '../robot/useRobotActions'
import { useRobotOperations } from '../robot/useRobotOperations'
import { SystemPluginCenter, BackpackPanel } from './PluginPanels'
import { robotAppToken } from '../../lib/robotPaths'
import {
  EcosystemMarket,
  DataWorkspace,
  NpmPublishPanel,
  GitReleasePanelNext
} from './WorkbenchPanels'
import {
  type SystemFeature,
  type FloatingWindowID,
  type Props,
  coreFeatureCatalog,
  systemFeatureLabel,
  setupPluginIcon
} from './workbenchHelpers'

export function useWorkbenchContent(
  {
    catalog,
    catalogTitle,
    section,
    root,
    localPackages,
    packagesLoading,
    packagesError,
    refetchPackages,
    openBackpackClone,
    busy,
    setAppEnabled,
    moveApp,
    setPendingBackpackRemoval,
    setForegroundLogsOpen,
    setForegroundLogsMinimized,
    activateFloatingWindow,
    developerMode,
    content,
    configContent,
    extensionConfigs,
    extensionConfigsLoading,
    runtime,
    runtimeLoading,
    operationTasks,
    refetchRuntime,
    refetchPM2Status,
    openPM2Logs,
    setPM2LogsMinimized,
    pm2Status,
    liveLoginRequest,
    page,
    setupPlugins,
    systemFeature,
    isPluginsLoading,
    isPluginsFetching,
    refetchSetupPlugins,
    taskWindowTarget,
    activeProject,
    projectValidation,
    buildMode,
    releaseVersion,
    setReleaseVersion,
    robotListLoading,
    robotListReady,
    canImport,
    importLegacy,
    openRobotClone,
    setSystemWindowFeature,
    foregroundLogsOpen,
    foregroundLogsMinimized,
    serviceWebview,
    serviceWebviewMinimized,
    setServiceWebviewMinimized,
    testContentOpen,
    testMinimized,
    setTestMinimized,
    liveContentOpen,
    liveMinimized,
    setLiveMinimized,
    pm2LogsOpen,
    pm2LogsMinimized,
    pm2ProcessesOpen,
    pm2ProcessesMinimized,
    setPM2ProcessesMinimized,
    systemWindows,
    setSystemWindows,
    activeSetupPlugins,
    guideActive,
    aiOpen,
    markUserNavigation,
    setAIOpen,
    setExplorerOpen,
    setExplorerFileRequest,
    setAuxiliaryTab,
    setTerminalOpen,
    guideStepsCollapsed,
    sidebarCollapsed,
    setGuideStepsCollapsed,
    setSidebarCollapsed,
    isCompact,
    explorerActive,
    workbenchView,
    terminalVisible,
    toggleTerminal,
    catalogLoading,
    appLaunching,
    botAppPages,
    testLaunching,
    setBuildMode,
    setCatalogTitle,
    setGitProjectSelection,
    setMobilePanel,
    mobilePanel,
    setGuideProgressTarget,
    setFileTabsTarget,
    auxiliaryEnabled,
    auxiliaryVisible,
    robotMenuInHeader,
    setRobotNavigationHidden,
    robotNavigationHidden
  }: Pick<
    ReturnType<typeof useWorkbenchSession>,
    | 'catalog'
    | 'catalogTitle'
    | 'section'
    | 'root'
    | 'localPackages'
    | 'packagesLoading'
    | 'packagesError'
    | 'refetchPackages'
    | 'openBackpackClone'
    | 'busy'
    | 'setAppEnabled'
    | 'moveApp'
    | 'setPendingBackpackRemoval'
    | 'setForegroundLogsOpen'
    | 'setForegroundLogsMinimized'
    | 'activateFloatingWindow'
    | 'developerMode'
    | 'content'
    | 'configContent'
    | 'extensionConfigs'
    | 'extensionConfigsLoading'
    | 'runtime'
    | 'runtimeLoading'
    | 'operationTasks'
    | 'refetchRuntime'
    | 'refetchPM2Status'
    | 'openPM2Logs'
    | 'setPM2LogsMinimized'
    | 'pm2Status'
    | 'liveLoginRequest'
    | 'page'
    | 'setupPlugins'
    | 'systemFeature'
    | 'isPluginsLoading'
    | 'isPluginsFetching'
    | 'refetchSetupPlugins'
    | 'taskWindowTarget'
    | 'activeProject'
    | 'projectValidation'
    | 'buildMode'
    | 'releaseVersion'
    | 'setReleaseVersion'
    | 'robotListLoading'
    | 'robotListReady'
    | 'canImport'
    | 'importLegacy'
    | 'openRobotClone'
    | 'setSystemWindowFeature'
    | 'foregroundLogsOpen'
    | 'foregroundLogsMinimized'
    | 'serviceWebview'
    | 'serviceWebviewMinimized'
    | 'setServiceWebviewMinimized'
    | 'testContentOpen'
    | 'testMinimized'
    | 'setTestMinimized'
    | 'liveContentOpen'
    | 'liveMinimized'
    | 'setLiveMinimized'
    | 'pm2LogsOpen'
    | 'pm2LogsMinimized'
    | 'pm2ProcessesOpen'
    | 'pm2ProcessesMinimized'
    | 'setPM2ProcessesMinimized'
    | 'systemWindows'
    | 'setSystemWindows'
    | 'activeSetupPlugins'
    | 'guideActive'
    | 'aiOpen'
    | 'markUserNavigation'
    | 'setAIOpen'
    | 'setExplorerOpen'
    | 'setExplorerFileRequest'
    | 'setAuxiliaryTab'
    | 'setTerminalOpen'
    | 'guideStepsCollapsed'
    | 'sidebarCollapsed'
    | 'setGuideStepsCollapsed'
    | 'setSidebarCollapsed'
    | 'isCompact'
    | 'explorerActive'
    | 'workbenchView'
    | 'terminalVisible'
    | 'toggleTerminal'
    | 'catalogLoading'
    | 'appLaunching'
    | 'botAppPages'
    | 'testLaunching'
    | 'setBuildMode'
    | 'setCatalogTitle'
    | 'setGitProjectSelection'
    | 'setMobilePanel'
    | 'mobilePanel'
    | 'setGuideProgressTarget'
    | 'setFileTabsTarget'
    | 'auxiliaryEnabled'
    | 'auxiliaryVisible'
    | 'robotMenuInHeader'
    | 'setRobotNavigationHidden'
    | 'robotNavigationHidden'
  >,
  {
    selectPage,
    openRobotFileEditor,
    openOperationTask,
    closeSystemWindow,
    selectSystemFeature,
    openMiniBrowser,
    closeMiniBrowserTab,
    leaveGuideForTool,
    openWorkbenchBrowserPage,
    openAuxiliaryTool
  }: Pick<
    ReturnType<typeof useWorkbenchTools>,
    | 'selectPage'
    | 'openRobotFileEditor'
    | 'openOperationTask'
    | 'closeSystemWindow'
    | 'selectSystemFeature'
    | 'openMiniBrowser'
    | 'closeMiniBrowserTab'
    | 'leaveGuideForTool'
    | 'openWorkbenchBrowserPage'
    | 'openAuxiliaryTool'
  >,
  {
    api,
    savePackageConfig,
    saveRuntimeLogin,
    removeProject,
    chooseDirectories,
    openSection
  }: Pick<
    ReturnType<typeof useRobotOperations>,
    | 'api'
    | 'savePackageConfig'
    | 'saveRuntimeLogin'
    | 'removeProject'
    | 'chooseDirectories'
    | 'openSection'
  >,
  {
    refreshConfigDraft,
    queueConfigSave,
    updateFileContent,
    openApp,
    openTest,
    openLive
  }: Pick<
    ReturnType<typeof useRobotActions>,
    | 'refreshConfigDraft'
    | 'queueConfigSave'
    | 'updateFileContent'
    | 'openApp'
    | 'openTest'
    | 'openLive'
  >,
  {
    report,
    checking,
    onCheck,
    onFix,
    onCreateRobot,
    onMinimizeSettings,
    guide,
    onOpenGuide
  }: Pick<
    Props,
    | 'report'
    | 'checking'
    | 'onCheck'
    | 'onFix'
    | 'onCreateRobot'
    | 'onMinimizeSettings'
    | 'guide'
    | 'onOpenGuide'
  >
) {
  const currentCatalog =
    catalog.find(group => group.title === catalogTitle) ?? catalog[0]
  const robotContent = (
    <>
      {section === 'backpack' && (
        <BackpackPanel
          key={root}
          root={root}
          items={localPackages?.items ?? []}
          loading={packagesLoading}
          failed={Boolean(packagesError)}
          onRefresh={() => void refetchPackages()}
          onOpenPlugins={() => selectPage('plugins')}
          onClone={openBackpackClone}
          busy={busy}
          onSetPrivate={enabled =>
            api('POST', {
              root,
              action: enabled
                ? 'enable-backpack-workspace'
                : 'disable-backpack-workspace'
            })
          }
          onSaveConfig={savePackageConfig}
          onConfigChanged={refreshConfigDraft}
          onSetAppEnabled={(packageName, enabled) =>
            queueConfigSave(root, () =>
              setAppEnabled({ root, package: packageName, enabled }).unwrap()
            )
          }
          onMoveApp={(source, target, after) =>
            queueConfigSave(root, () =>
              moveApp({ root, source, target, after }).unwrap()
            )
          }
          onRemove={async packageName => setPendingBackpackRemoval(packageName)}
          onReplace={async (packageName, version, force = false) =>
            api('POST', {
              root,
              action: force
                ? 'force-sync-local-package-release'
                : 'sync-local-package-release',
              package: packageName,
              version,
              ...(force ? { confirm: 'true' } : {})
            })
          }
          onPackageAction={(action, packageName, value = '') =>
            api('POST', {
              root,
              action,
              package: packageName,
              ...(action === 'stash-sync-local-package-release'
                ? { version: value }
                : { message: value })
            })
          }
          onOpenLogs={() => {
            if (openNativeRobotTool('foreground-logs', root)) return
            setForegroundLogsOpen(true)
            setForegroundLogsMinimized(false)
            activateFloatingWindow('foregroundLogs')
          }}
        />
      )}
      {developerMode && section === 'npmrc' && (
        <NpmrcConfigForm
          content={content}
          onChange={nextContent => updateFileContent('.npmrc', nextContent)}
          onOpenText={() => openRobotFileEditor('.npmrc')}
        />
      )}
      {developerMode && section === 'env' && (
        <EnvConfigForm
          content={content}
          onChange={nextContent => updateFileContent('.env', nextContent)}
          onOpenText={() => openRobotFileEditor('.env')}
        />
      )}
      {section === 'config' && (
        <RobotConfigForm
          root={root}
          onInstall={(action, target) =>
            api('POST', { root, action, package: target })
          }
          content={configContent}
          onChange={next => updateFileContent('alemon.config.yaml', next)}
          toolbar={
            <OpenTextFileButton
              file="alemon.config.yaml"
              onOpen={() => openRobotFileEditor('alemon.config.yaml')}
            />
          }
          extensionConfig={
            <ProjectExtensionConfigsPanel
              configs={extensionConfigs}
              loading={extensionConfigsLoading}
              onSave={(pkg, values) => savePackageConfig(pkg, values)}
            />
          }
        />
      )}
      {section === 'runtime' && (
        <RuntimePanel
          overview={runtime}
          root={root}
          loading={runtimeLoading}
          busy={busy}
          developmentRunning={operationTasks.some(
            item =>
              item.root === root &&
              item.action === 'dev' &&
              item.status === 'running'
          )}
          foregroundRunning={operationTasks.some(
            item =>
              item.root === root &&
              item.action === 'app' &&
              item.status === 'running'
          )}
          developmentStopping={operationTasks.some(
            item =>
              item.root === root &&
              item.action === 'dev-stop' &&
              item.status === 'running'
          )}
          foregroundStopping={operationTasks.some(
            item =>
              item.root === root &&
              item.action === 'app-stop' &&
              item.status === 'running'
          )}
          onRefresh={() => {
            void refetchRuntime()
            void refetchPM2Status()
          }}
          onOpenPM2Logs={() => {
            if (openNativeRobotTool('pm2-logs', root)) return
            openPM2Logs()
            setPM2LogsMinimized(false)
            activateFloatingWindow('pm2Logs')
          }}
          onOpenForegroundLogs={() => {
            if (openNativeRobotTool('foreground-logs', root)) return
            setForegroundLogsOpen(true)
            setForegroundLogsMinimized(false)
            activateFloatingWindow('foregroundLogs')
          }}
          onOpenScriptLogs={taskId => openOperationTask(root, taskId)}
          onRun={(action, packageName, message) =>
            api('POST', {
              root,
              action,
              ...(packageName ? { package: packageName } : {}),
              ...(message ? { message } : {})
            }).then(async success => {
              if (success) {
                // Refresh before the caller continues (e.g. installing a
                // connection package) so the runtime overview's per-platform
                // "installed" flag is already fresh. A failed refresh must not
                // reject the original operation result.
                try {
                  await refetchRuntime().unwrap()
                  // PM2 status is always refreshed here; gating it on the
                  // closure's pm2Configured would skip the fetch right after a
                  // "修复后台运行" generated the config, leaving the card stuck
                  // on "启动服务".
                  await refetchPM2Status()
                } catch {
                  // Keep the original result; the overview refetches on next poll.
                }
              }
              return success
            })
          }
          onRefreshOverview={async () => {
            try {
              return await refetchRuntime().unwrap()
            } catch {
              return runtime
            }
          }}
          pm2Running={Boolean(pm2Status?.running)}
          onSaveLogin={saveRuntimeLogin}
          onSavePackageConfig={savePackageConfig}
          liveLoginRequest={liveLoginRequest}
          developerMode={developerMode}
        />
      )}
    </>
  )

  const catalogContent = (
    <DeferredPanel label="资源市场">
      <EcosystemMarket
        key={`${root}:${page}:${currentCatalog?.id ?? ''}`}
        root={root}
        type={page === 'connections' ? 'connector' : 'js-plugin'}
        subtype={currentCatalog?.id}
        category={currentCatalog?.title ?? '全部'}
        busy={busy}
        onRun={(action, packageName) =>
          api('POST', { root, action, package: packageName })
        }
        onSaveConfig={savePackageConfig}
      />
    </DeferredPanel>
  )
  const workspaceSetupPlugin = setupPlugins.find(
    item => systemFeature === `setup:${item.id}`
  )
  const systemWindowContent = (
    feature: SystemFeature,
    sidebarLayout = false
  ) => {
    const setupPlugin = setupPlugins.find(
      item => feature === `setup:${item.id}`
    )
    return feature === 'data' ? (
      <ErrorBoundary>
        <Suspense
          fallback={
            <p className="p-4" role="status">
              正在加载数据管理…
            </p>
          }
        >
          <DataWorkspace />
        </Suspense>
      </ErrorBoundary>
    ) : feature === 'plugins' ? (
      <SystemPluginCenter
        plugins={setupPlugins}
        pluginsLoading={isPluginsLoading || isPluginsFetching}
        sidebarLayout={sidebarLayout}
        onOpen={id => {
          closeSystemWindow('plugins')
          selectSystemFeature(`setup:${id}`)
        }}
        onRefresh={() => void refetchSetupPlugins()}
      />
    ) : feature === 'accounts' ? (
      <AccountManagementPage />
    ) : feature === 'tasks' ? (
      <OperationTasksPage
        key={taskWindowTarget?.revision}
        root={taskWindowTarget?.root ?? root}
        initialTaskId={taskWindowTarget?.id}
        sidebarLayout={sidebarLayout}
      />
    ) : feature === 'environment' ? (
      <EnvironmentPage
        report={report}
        checking={checking}
        sidebarLayout={sidebarLayout}
        onRefresh={onCheck}
        onFix={onFix}
      />
    ) : setupPlugin ? (
      <SetupPluginCenter
        plugin={setupPlugin}
        onOpenBrowserTab={(url, tabID) =>
          openMiniBrowser(url, tabID, true, true)
        }
        onCloseBrowserTab={closeMiniBrowserTab}
      />
    ) : null
  }
  const invalidProject = Boolean(
    activeProject && projectValidation && !projectValidation.valid
  )
  const robotNavigationProject =
    !systemFeature && !invalidProject ? activeProject : undefined
  const workspace =
    systemFeature === 'plugins' ? (
      <SystemPluginCenter
        plugins={setupPlugins}
        pluginsLoading={isPluginsLoading || isPluginsFetching}
        onOpen={id => selectSystemFeature(`setup:${id}`)}
        onRefresh={() => void refetchSetupPlugins()}
      />
    ) : systemFeature === 'accounts' ? (
      <AccountManagementPage />
    ) : systemFeature === 'tasks' ? (
      <OperationTasksPage root={root} />
    ) : systemFeature === 'environment' ? (
      <EnvironmentPage
        report={report}
        checking={checking}
        onRefresh={onCheck}
        onFix={onFix}
      />
    ) : workspaceSetupPlugin ? (
      <SetupPluginCenter
        plugin={workspaceSetupPlugin}
        onOpenBrowserTab={(url, tabID) =>
          openMiniBrowser(url, tabID, true, true)
        }
        onCloseBrowserTab={closeMiniBrowserTab}
      />
    ) : invalidProject ? (
      <InvalidWorkspace
        project={activeProject!}
        reason={projectValidation?.error}
        onRemove={() => removeProject(activeProject!.id)}
        onChoose={chooseDirectories}
      />
    ) : activeProject ? (
      <>
        {page === 'robot' && robotContent}
        {developerMode && page === 'build' && (
          <section className="bot-build-page">
            {buildMode === 'npm' ? (
              <DeferredPanel label="npm 发布">
                <NpmPublishPanel
                  root={root}
                  busy={busy}
                  onRun={(action, values) =>
                    api('POST', { root, action, ...values })
                  }
                />
              </DeferredPanel>
            ) : (
              <DeferredPanel label="Git 发布">
                <GitReleasePanelNext
                  root={root}
                  busy={busy}
                  version={releaseVersion}
                  onVersionChange={setReleaseVersion}
                />
              </DeferredPanel>
            )}
          </section>
        )}
        {['plugins', 'connections', 'modules'].includes(page) && catalogContent}
      </>
    ) : robotListLoading ? (
      <p role="status" className="p-5">
        正在读取账户机器人列表…
      </p>
    ) : !robotListReady ? null : (
      <WorkspaceWelcome
        onImport={canImport ? () => void importLegacy() : undefined}
        onCreate={onCreateRobot}
        onAdd={chooseDirectories}
        onClone={openRobotClone}
      />
    )

  const environmentWarning = Boolean(
    report?.checks.some(item => item.status !== 'ready' && !item.optional)
  )

  const openWindows: (WorkbenchToolAction & {
    minimized: boolean
    minimize: () => void
  })[] = []
  function addOpenWindow(
    id: FloatingWindowID,
    open: boolean,
    minimized: boolean,
    label: string,
    icon: ReactNode,
    setMinimized: (value: boolean) => void
  ) {
    if (!open) return
    openWindows.push({
      id,
      minimized,
      label: `${minimized ? '恢复' : '切换到'}${label}`,
      icon,
      minimize: () => setMinimized(true),
      activate: () => {
        if (minimized) setMinimized(false)
        if (id.startsWith('system:'))
          setSystemWindowFeature(id.slice('system:'.length))
        activateFloatingWindow(id)
      }
    })
  }
  addOpenWindow(
    'foregroundLogs',
    foregroundLogsOpen,
    foregroundLogsMinimized,
    '前台日志',
    <ClipboardList />,
    setForegroundLogsMinimized
  )
  addOpenWindow(
    'serviceWebview',
    Boolean(serviceWebview),
    serviceWebviewMinimized,
    serviceWebview?.title ?? '服务页面',
    <Monitor />,
    setServiceWebviewMinimized
  )
  addOpenWindow(
    'test',
    testContentOpen,
    testMinimized,
    '测试窗口',
    <FlaskConical />,
    setTestMinimized
  )
  addOpenWindow(
    'live',
    liveContentOpen,
    liveMinimized,
    '在线聊天',
    <MessageSquare />,
    setLiveMinimized
  )
  addOpenWindow(
    'pm2Logs',
    pm2LogsOpen,
    pm2LogsMinimized,
    'PM2 日志',
    <Terminal />,
    setPM2LogsMinimized
  )
  addOpenWindow(
    'pm2Status',
    pm2ProcessesOpen,
    pm2ProcessesMinimized,
    'PM2 进程',
    <Activity />,
    setPM2ProcessesMinimized
  )
  for (const [feature, state] of Object.entries(systemWindows)) {
    addOpenWindow(
      `system:${feature}`,
      true,
      state.minimized,
      feature === 'browser'
        ? '浏览器'
        : systemFeatureLabel(feature, setupPlugins),
      coreFeatureCatalog.find(item => item.id === feature)?.icon ?? (
        <Settings />
      ),
      minimized =>
        setSystemWindows(current => ({
          ...current,
          [feature]: { minimized }
        }))
    )
  }
  const systemTools = coreFeatureCatalog.map(
    ({ id, label, icon, experimental }) => ({
      id,
      label: id === 'environment' ? '全局环境' : label,
      icon:
        id === 'environment' && checking ? (
          <Loader2 className="animate-spin" />
        ) : id === 'environment' && environmentWarning ? (
          <AlertTriangle />
        ) : (
          icon
        ),
      experimental,
      activate: () => {
        const existing = openWindows.find(
          window => window.id === `system:${id}`
        )
        if (existing) existing.activate()
        else selectSystemFeature(id)
        if (id === 'environment' && !bridge) onCheck()
      }
    })
  )
  const pluginTools = activeSetupPlugins.map(plugin => {
    const id = `setup:${plugin.id}`
    return {
      id,
      label: plugin.navigation.label || plugin.name,
      icon: setupPluginIcon(plugin.navigation.icon),
      activate: () => selectSystemFeature(id)
    }
  })
  const railWindows = openWindows.filter(
    window =>
      !systemTools.some(tool => window.id === `system:${tool.id}`) &&
      !pluginTools.some(tool => window.id === `system:${tool.id}`)
  )
  function showWorkbenchHome() {
    for (const window of openWindows) {
      if (!window.minimized) window.minimize()
    }
    setSystemWindowFeature(null)
    if (guideActive) leaveGuideForTool(false)
    else if (aiOpen) markUserNavigation()
    setAIOpen(false)
    setExplorerOpen(false)
    setExplorerFileRequest(null)
    setAuxiliaryTab(null)
    setTerminalOpen(false)
    onMinimizeSettings()
  }

  const workbarCollapsed = guideActive ? guideStepsCollapsed : sidebarCollapsed
  const setWorkbarCollapsed = guideActive
    ? setGuideStepsCollapsed
    : setSidebarCollapsed
  const workbarToggleLabel = isCompact
    ? guideActive
      ? '打开引导流程'
      : explorerActive
        ? '打开文件目录'
        : '打开机器人导航'
    : guideActive
      ? workbarCollapsed
        ? '展开引导流程'
        : '折叠引导流程'
      : workbarCollapsed
        ? '展开侧边栏'
        : '折叠侧边栏'
  const inlineCaption = desktopPlatform === 'mac'
  const floatingHeader = workbenchView === 'dsh'
  const panelActions = [
    {
      title: '终端',
      label: terminalVisible ? '收起终端面板' : '打开终端',
      icon: <Terminal className="size-4" aria-hidden="true" />,
      expanded: terminalVisible,
      toggle: toggleTerminal
    }
  ]

  function renderRobotControls(closeMenu?: () => void) {
    if (workbenchView !== 'home' || !robotNavigationProject) return null
    return (
      <ControlCard
        dropdown={Boolean(closeMenu)}
        page={page}
        section={section}
        project={robotNavigationProject}
        buildMode={buildMode}
        catalog={catalog}
        catalogTitle={catalogTitle}
        catalogLoading={catalogLoading}
        developerMode={developerMode}
        appLaunching={appLaunching}
        onOpenApp={() => {
          closeMenu?.()
          void openApp()
        }}
        appPages={botAppPages}
        onOpenAppPage={id => {
          closeMenu?.()
          openWorkbenchBrowserPage(
            `/api/v1/robot/webview/${robotAppToken(root)}/${encodeURIComponent(id)}/`
          )
        }}
        testLaunching={testLaunching}
        onOpenTest={() => {
          closeMenu?.()
          void openTest()
        }}
        onOpenLive={() => {
          closeMenu?.()
          void openLive()
        }}
        onPage={nextPage => {
          closeMenu?.()
          selectPage(nextPage)
        }}
        onSection={openSection}
        onOpenManifest={() => {
          closeMenu?.()
          openRobotFileEditor('package.json')
        }}
        onBuildMode={mode => {
          markUserNavigation()
          setBuildMode(mode)
        }}
        onCatalog={title => {
          setCatalogTitle(title)
        }}
        onGit={() => {
          closeMenu?.()
          setGitProjectSelection(null)
          openAuxiliaryTool('git')
        }}
      />
    )
  }

  const contentHeader = (
    <header
      className="workbench-content-header topbar relative z-50 flex min-w-0 shrink-0 items-center justify-between gap-x-2 bg-(--theme-surface-panel) px-3"
      data-floating={floatingHeader || undefined}
    >
      <div
        className={cn(
          'flex min-w-0 shrink-0 items-center gap-1.5',
          !inlineCaption && !explorerActive && 'flex-1'
        )}
      >
        {workbenchView !== 'dsh' && (
          <Button
            variant="icon"
            onClick={() =>
              isCompact
                ? setMobilePanel('projects')
                : setWorkbarCollapsed(value => !value)
            }
            aria-label={workbarToggleLabel}
            aria-pressed={
              isCompact ? mobilePanel === 'projects' : !workbarCollapsed
            }
            title={workbarToggleLabel}
          >
            {isCompact || workbarCollapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        )}
        {guide && <div ref={setGuideProgressTarget} className="min-w-0" />}
      </div>
      {explorerActive && (
        <div
          ref={setFileTabsTarget}
          className={cn(
            'workbench-file-tabs flex min-w-0 items-center',
            (isCompact || !inlineCaption) && 'flex-1'
          )}
        />
      )}
      {inlineCaption && (
        <WorkbenchDragRegion
          className={cn(
            'workbench-content-drag self-stretch',
            (!isCompact || !explorerActive) && 'flex-1',
            explorerActive && !isCompact ? 'min-w-6' : 'min-w-0'
          )}
        />
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <WorkbenchQuickActions
          developerMode={developerMode}
          minimizedWindows={openWindows.filter(window => window.minimized)}
          panelActions={
            isCompact && !auxiliaryEnabled ? panelActions : undefined
          }
        />
        {!isCompact &&
          !auxiliaryEnabled &&
          panelActions.map(action => (
            <Button
              key={action.title}
              variant="icon"
              onClick={action.toggle}
              aria-label={action.label}
              aria-expanded={action.expanded}
              title={action.title}
            >
              {action.icon}
            </Button>
          ))}
        {auxiliaryEnabled && (
          <Button
            variant="icon"
            className="aria-expanded:bg-(--theme-surface-active)!"
            aria-label="辅助标签页"
            aria-expanded={auxiliaryVisible}
            title={auxiliaryVisible ? '收起辅助标签页' : '打开辅助标签页'}
            onClick={() => setAuxiliaryTab(auxiliaryVisible ? null : 'new')}
          >
            <PanelsTopLeft className="size-4" aria-hidden="true" />
          </Button>
        )}
        {workbenchView === 'home' &&
          robotNavigationProject &&
          (robotMenuInHeader ? (
            <WorkbenchTools
              label="打开机器人功能导航"
              menuLabel="机器人功能菜单"
              menuClassName="workbench-settings-menu workbench-robot-menu"
              restoreFocusOnClose
              icon={<PanelRightOpen className="size-4" aria-hidden="true" />}
            >
              {close => renderRobotControls(close)}
            </WorkbenchTools>
          ) : (
            <Button
              variant="icon"
              onClick={() => setRobotNavigationHidden(value => !value)}
              aria-label={
                robotNavigationHidden ? '显示机器人导航' : '隐藏机器人导航'
              }
              aria-pressed={!robotNavigationHidden}
              title={
                robotNavigationHidden ? '显示机器人导航' : '隐藏机器人导航'
              }
            >
              {robotNavigationHidden ? (
                <PanelRightOpen className="size-4" />
              ) : (
                <PanelRightClose className="size-4" />
              )}
            </Button>
          ))}
        <Button
          variant="icon"
          size="inherit"
          className="size-8 p-0"
          onClick={guide ? guide.onClose : onOpenGuide}
          aria-label={guide ? '返回工作台' : '打开引导'}
          title={guide ? '返回工作台' : '打开引导'}
        >
          {guide ? (
            <LayoutDashboard className="size-4" />
          ) : (
            <CircleQuestionMark className="size-4" />
          )}
        </Button>
      </div>
    </header>
  )
  return {
    inlineCaption,
    railWindows,
    systemTools,
    pluginTools,
    showWorkbenchHome,
    workbarCollapsed,
    renderRobotControls,
    contentHeader,
    workspace,
    systemWindowContent
  } as const
}
