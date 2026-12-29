import { useWorkbench } from '../../store/guideStore'
import type { TerminalPanelHandle } from '../../components/TerminalPanel'
import { useAccountRobots } from '../../hooks/useAccountRobots'
import type { BrowserCommand } from '../../components/MiniBrowserWindow'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { useLocation, useNavigate } from '../../hooks/useWorkbenchRoute'
import {
  readDashboardNavigation,
  writeDashboardNavigation,
  type DashboardBuildMode,
  type DashboardConfigEditor
} from '../../lib/dashboardNavigation'
import { directoryName } from '../../lib/directoryName'
import { bridge, markNativeRuntimeReady } from '../../components/nativeWindow'
import { type HostToast } from '../../components/PluginHostUi'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport'
import { useIsPadViewport } from '../../hooks/useIsPadViewport'
import {
  useCatalogQuery,
  useLazyRobotFileQuery,
  useLazyRobotProjectQuery,
  useLocalPackagesQuery,
  usePackageConfigsQuery,
  useRobotRuntimeQuery,
  useRobotPM2StatusQuery,
  useLazyAppPortQuery,
  useLazyTestPortQuery,
  useSaveAppPortMutation,
  useSaveTestPortMutation,
  useBotAppPagesQuery,
  useSetAppEnabledMutation,
  useMoveAppMutation,
  useRobotTasksQuery,
  useLazyRobotTaskQuery,
  useSaveRobotLoginMutation,
  useSetSystemCurrentRobotMutation,
  useSetupPluginsQuery,
  useStartRobotTaskMutation,
  useWritePackageConfigMutation,
  useWriteRobotFileMutation
} from '../../store/workspaceApi'
import { type RootState } from '../../store/guideStore'
import {
  type Page,
  type Section,
  type Project
} from '../../components/dashboardProjectUtils'
import {
  type SystemFeature,
  type SystemWindowState,
  type AuxiliaryTool,
  type FloatingWindowID,
  type Props
} from './workbenchHelpers'

export function useWorkbenchSession({
  guide,
  initialRobots
}: Pick<Props, 'guide' | 'initialRobots'>) {
  const navigate = useNavigate()
  const dataTab = useWorkbench((state: RootState) => state.dataPreferences.tab)
  const location = useLocation()
  const guideActive = Boolean(guide)
  const navigationFromURL = useMemo(
    () => readDashboardNavigation(location.search),
    [location.search]
  )
  const [page, setPage] = useState<Page>(() => navigationFromURL.page)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [guideStepsCollapsed, setGuideStepsCollapsed] = useState(false)
  const [robotNavigationHidden, setRobotNavigationHidden] = useState(false)
  const isCompact = useIsMobileViewport()
  const isTablet = useIsPadViewport()
  const [mobilePanel, setMobilePanel] = useState<'projects' | null>(null)
  const contentColumn = useRef<HTMLDivElement>(null)
  const [narrowContent, setNarrowContent] = useState(false)
  const robotMenuInHeader = isCompact || narrowContent
  useLayoutEffect(() => {
    const column = contentColumn.current
    if (!column) return
    const measure = () => setNarrowContent(column.clientWidth <= 700)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(column)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!isCompact) setMobilePanel(null)
  }, [isCompact, setMobilePanel])
  const [systemFeature, setSystemFeature] = useState<SystemFeature | null>(null)
  const [systemWindowFeature, setSystemWindowFeature] =
    useState<SystemFeature | null>(null)
  const [systemWindows, setSystemWindows] = useState<
    Record<SystemFeature, SystemWindowState>
  >({})
  const [section, setSection] = useState<Section>(
    () => navigationFromURL.section
  )
  const [operationNotices, setOperationNotices] = useState<
    (HostToast & { taskRoot?: string })[]
  >([])
  const [taskWindowTarget, setTaskWindowTarget] = useState<{
    id: string
    root: string
    revision: string
  } | null>(null)
  const [terminalOpen, setTerminalOpen] = useState(false)
  const [terminalRoot, setTerminalRoot] = useState<string | null>(null)
  const terminalPanel = useRef<TerminalPanelHandle>(null)
  const [foregroundLogsOpen, setForegroundLogsOpen] = useState(false)
  const [foregroundLogsMinimized, setForegroundLogsMinimized] = useState(false)
  const [serviceWebview, setServiceWebview] = useState<{
    title: string
    url: string
    src: string
  } | null>(null)
  const [serviceWebviewMinimized, setServiceWebviewMinimized] = useState(false)
  const [browserRequestedURL, setBrowserRequestedURL] =
    useState<BrowserCommand | null>(null)
  const [browserHomeVersion, setBrowserHomeVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [catalogTitle, setCatalogTitle] = useState('')
  const [configEditor, setConfigEditor] = useState<DashboardConfigEditor>(
    () => navigationFromURL.configEditor
  )
  const [buildMode, setBuildMode] = useState<DashboardBuildMode>(
    () => navigationFromURL.buildMode
  )
  const [releaseVersion, setReleaseVersion] = useState('')
  const [directoryPickerOpen, setDirectoryPickerOpen] = useState(false)
  const [cloneProgress, setCloneProgress] = useState(0)
  const [cloneStatus, setCloneStatus] = useState('正在准备克隆…')
  const [gitCloneMode, setGitCloneMode] = useState<'robot' | 'package'>('robot')
  const [gitCloneOpen, setGitCloneOpen] = useState(false)
  const [gitDestinationPickerOpen, setGitDestinationPickerOpen] =
    useState(false)
  const [gitDestination, setGitDestination] = useState('')
  const openRobotClone = () => {
    setGitCloneMode('robot')
    setGitCloneOpen(true)
  }
  const openBackpackClone = () => {
    setGitCloneMode('package')
    setGitCloneOpen(true)
  }
  const [appPortDialog, setAppPortDialog] = useState(false)
  const [appPortValue, setAppPortValue] = useState('')
  const [appPortBusy, setAppPortBusy] = useState(false)
  const [testPortDialog, setTestPortDialog] = useState(false)
  const [testPortValue, setTestPortValue] = useState('')
  const [testPortBusy, setTestPortBusy] = useState(false)
  const [livePortDialog, setLivePortDialog] = useState(false)
  const [livePortValue, setLivePortValue] = useState('')
  const [livePortBusy, setLivePortBusy] = useState(false)
  const [liveLoginRequest, setLiveLoginRequest] = useState(0)
  const [appLaunching, setAppLaunching] = useState(false)
  const [testLaunching, setTestLaunching] = useState(false)
  const [testContentOpen, setTestContentOpen] = useState(false)
  const [testMinimized, setTestMinimized] = useState(false)
  const [liveContentOpen, setLiveContentOpen] = useState(false)
  const [liveMinimized, setLiveMinimized] = useState(false)
  const [pendingAppPageID, setPendingAppPageID] = useState('')
  const [pm2LogsOpen, setPM2LogsOpen] = useState(false)
  const [pm2LogsMounted, setPM2LogsMounted] = useState(false)
  const openPM2Logs = () => {
    setPM2LogsMounted(true)
    setPM2LogsOpen(true)
  }
  const [pm2LogsMinimized, setPM2LogsMinimized] = useState(false)
  const [pm2ProcessesOpen, setPM2ProcessesOpen] = useState(false)
  const [pm2ProcessesMinimized, setPM2ProcessesMinimized] = useState(false)
  const [windowLayers, setWindowLayers] = useState<Record<string, number>>({
    foregroundLogs: 109,
    serviceWebview: 110,
    app: 103,
    test: 104,
    live: 105,
    pm2Logs: 106,
    pm2Status: 107
  })
  const nextWindowLayer = useRef(108)
  const [invalidDirectory, setInvalidDirectory] = useState('')
  const [pendingBackpackRemoval, setPendingBackpackRemoval] = useState('')
  const [pendingProjectRemoval, setPendingProjectRemoval] = useState<
    string | null
  >(null)
  const [aiOpen, setAIOpen] = useState(() => navigationFromURL.dshOpen)
  const [dshRoot, setDSHRoot] = useState('')
  const [explorerOpen, setExplorerOpen] = useState(false)
  const [explorerMounted, setExplorerMounted] = useState(false)
  const workbenchView = guideActive
    ? 'guide'
    : aiOpen
      ? 'dsh'
      : explorerOpen
        ? 'explorer'
        : 'home'
  const explorerActive = workbenchView === 'explorer'
  const auxiliaryEnabled = explorerActive || workbenchView === 'home'
  const [auxiliaryTab, setAuxiliaryTab] = useState<
    'new' | 'terminal' | AuxiliaryTool | null
  >(null)
  const [openedAuxiliaryTools, setOpenedAuxiliaryTools] = useState<
    AuxiliaryTool[]
  >([])
  const [fileTabsTarget, setFileTabsTarget] = useState<HTMLDivElement | null>(
    null
  )
  const [gitDiffTarget, setGitDiffTarget] = useState<HTMLDivElement | null>(
    null
  )
  const [directoryTarget, setDirectoryTarget] = useState<HTMLDivElement | null>(
    null
  )
  const [auxiliaryDirectoryTarget, setAuxiliaryDirectoryTarget] =
    useState<HTMLDivElement | null>(null)
  const [guideStepsTarget, setGuideStepsTarget] =
    useState<HTMLDivElement | null>(null)
  const [guideProgressTarget, setGuideProgressTarget] =
    useState<HTMLDivElement | null>(null)
  const [gitProjectSelection, setGitProjectSelection] = useState<{
    workspaceID: string
    projectID: string
  } | null>(null)
  const [explorerFileRequest, setExplorerFileRequest] = useState<{
    root: string
    path: string
    pendingSave?: boolean
  } | null>(null)
  const [terminalToolbarTarget, setTerminalToolbarTarget] =
    useState<HTMLDivElement | null>(null)
  const auxiliaryVisible = auxiliaryEnabled && auxiliaryTab !== null
  const terminalVisible =
    terminalOpen && (!auxiliaryEnabled || auxiliaryTab === 'terminal')
  const activateFloatingWindow = useCallback(
    (id: FloatingWindowID) => {
      const layer = ++nextWindowLayer.current
      setWindowLayers(current => ({ ...current, [id]: layer }))
      window.dispatchEvent(
        new CustomEvent('alx:desktop-window-layer', { detail: layer })
      )
    },
    [setWindowLayers]
  )
  useEffect(() => {
    const syncWindowLayer = (event: Event) => {
      const layer = (event as CustomEvent<number>).detail
      if (typeof layer === 'number')
        nextWindowLayer.current = Math.max(nextWindowLayer.current, layer)
    }
    window.addEventListener('alx:desktop-window-layer', syncWindowLayer)
    return () =>
      window.removeEventListener('alx:desktop-window-layer', syncWindowLayer)
  }, [])
  // Plugin list changes arrive over SSE (setup/plugins/events), so the query
  // only refetches when the registry actually changes instead of polling.
  const {
    data: setupPluginsData,
    refetch: refetchSetupPlugins,
    isLoading: isPluginsLoading,
    isFetching: isPluginsFetching
  } = useSetupPluginsQuery(undefined, {
    refetchOnMountOrArgChange: true
  })
  // The backend serialises an empty plugin registry as JSON null; normalise to
  // an array so render-time .find/.filter never reads a null value.
  const setupPlugins = Array.isArray(setupPluginsData) ? setupPluginsData : []
  const activeSetupPlugins = setupPlugins.filter(
    plugin => plugin.enabled && !plugin.online
  )
  const environmentChecked = useRef(false)
  const eventsRef = useRef<EventSource | null>(null)
  const opsRefreshTimer = useRef<number | null>(null)
  const [loginDialog, setLoginDialog] = useState<{
    root: string
    platform: string
    loginId: string
    qrURL: string
    challengeURL: string
    refreshed: boolean
  } | null>(null)
  const {
    scope: robotScope,
    change: changeRobotList,
    ready: robotListReady,
    loading: robotListLoading,
    error: robotListError,
    retry: retryRobotList,
    canImport,
    importLegacy
  } = useAccountRobots(initialRobots)
  const rawProjects = useWorkbench(
    (state: RootState) => state.workspace.projects
  )
  // Keep a stable array reference so effects depending on it do not re-run on
  // every render when the selector briefly yields null/undefined.
  // Persisted projects may carry a stale full-path name from older releases
  // (Windows separators were not split), so always derive the display name
  // from the path here.
  const projects = useMemo(
    () =>
      ((rawProjects ?? []) as Project[]).map(project => ({
        ...project,
        name: directoryName(project.path)
      })),
    [rawProjects]
  )
  const activeProjectID = useWorkbench(
    (state: RootState) => state.workspace.activeProjectID
  )
  const developerMode = useWorkbench(
    (state: RootState) => state.workspace.developerMode
  )
  const activeProject = projects.find(item => item.id === activeProjectID)
  const gitProject =
    (gitProjectSelection?.workspaceID === activeProjectID
      ? projects.find(item => item.id === gitProjectSelection?.projectID)
      : undefined) ?? activeProject
  const root = activeProject?.path ?? ''
  const dshRobotRoots = useMemo(
    () => projects.map(project => project.path),
    [projects]
  )
  const requestedDSHRoot = aiOpen ? navigationFromURL.root || root : dshRoot
  const dshTarget = dshRobotRoots.includes(requestedDSHRoot)
    ? requestedDSHRoot
    : ''
  useEffect(() => {
    if (aiOpen && dshTarget) setDSHRoot(dshTarget)
  }, [aiOpen, dshTarget, setDSHRoot])

  function openTerminal() {
    if (!terminalOpen) {
      setTerminalRoot(root)
      setTerminalOpen(true)
    }
    if (auxiliaryEnabled) setAuxiliaryTab('terminal')
  }

  function toggleTerminal() {
    if (terminalVisible) {
      setTerminalOpen(false)
      return
    }
    openTerminal()
  }

  function openAuxiliaryTerminal() {
    openTerminal()
    if (terminalOpen || terminalRoot === root)
      void terminalPanel.current?.addSession()
  }
  const [setSystemCurrentRobot] = useSetSystemCurrentRobotMutation()
  useEffect(() => {
    void setSystemCurrentRobot({ root })
      .unwrap()
      .catch(() => {
        // The bridge is auxiliary: an unavailable host context must never
        // interrupt ordinary project navigation.
      })
  }, [root, setSystemCurrentRobot])
  const applyingURLNavigation = useRef(false)
  const lastURLNavigationSearch = useRef(location.search)
  const pendingHistoryNavigation = useRef(false)

  // User-initiated page changes should behave like ordinary browser navigation;
  // defaults, capability checks and URL normalisation intentionally replace.
  const markUserNavigation = useCallback(() => {
    pendingHistoryNavigation.current = true
  }, [])

  // Project selection is navigation as well. Writing the destination root
  // first prevents the URL restoration effect from immediately selecting the
  // previous project again.
  const openProject = useCallback(
    (id: string, dshOpen = false) => {
      const project = projects.find(item => item.id === id)
      if (!project) return
      const search = writeDashboardNavigation(
        guideActive ? '' : location.search,
        {
          root: project.path,
          page: 'robot',
          section: 'runtime',
          buildMode,
          configEditor,
          dshOpen
        }
      )
      if (!guideActive && search === location.search) {
        void changeRobotList({ action: 'select', id })
        return
      }
      navigate(
        {
          pathname: guideActive ? '/dashboard/robot' : location.pathname,
          search,
          hash: location.hash
        },
        { replace: false }
      )
    },
    [
      buildMode,
      configEditor,
      changeRobotList,
      guideActive,
      location.hash,
      location.pathname,
      location.search,
      navigate,
      projects
    ]
  )

  useEffect(() => {
    if (!bridge) return
    const select = (event: Event) =>
      openProject((event as CustomEvent<string>).detail)
    window.addEventListener('alx:native-open-project', select)
    return () => window.removeEventListener('alx:native-open-project', select)
  }, [openProject])

  useEffect(() => {
    markNativeRuntimeReady()
  }, [])

  // URL is the durable source for navigation only. Effects triggered by a
  // browser back/forward action update state first; the following state-to-URL
  // effect then deliberately skips one turn to avoid replacing that history
  // entry with stale state.
  useEffect(() => {
    if (guideActive) return
    if (lastURLNavigationSearch.current === location.search) return
    lastURLNavigationSearch.current = location.search
    let changed = false
    if (page !== navigationFromURL.page) {
      setPage(navigationFromURL.page)
      changed = true
    }
    if (section !== navigationFromURL.section) {
      setSection(navigationFromURL.section)
      changed = true
    }
    if (buildMode !== navigationFromURL.buildMode) {
      setBuildMode(navigationFromURL.buildMode)
      changed = true
    }
    if (configEditor !== navigationFromURL.configEditor) {
      setConfigEditor(navigationFromURL.configEditor)
      changed = true
    }
    if (aiOpen !== navigationFromURL.dshOpen) {
      setAIOpen(navigationFromURL.dshOpen)
      changed = true
    }
    if (changed) applyingURLNavigation.current = true
  }, [
    aiOpen,
    buildMode,
    configEditor,
    guideActive,
    location.search,
    navigationFromURL,
    page,
    section,
    setAIOpen,
    setBuildMode,
    setConfigEditor,
    setPage,
    setSection
  ])

  useEffect(() => {
    if (guideActive) return
    if (applyingURLNavigation.current) {
      applyingURLNavigation.current = false
      return
    }
    // Do not replace an incoming root before its project has been selected or
    // validated. This makes direct links and browser back/forward deterministic.
    if (navigationFromURL.root && navigationFromURL.root !== root) return
    const search = writeDashboardNavigation(location.search, {
      root,
      page,
      section,
      buildMode,
      configEditor,
      dshOpen: aiOpen
    })
    if (search === location.search) {
      pendingHistoryNavigation.current = false
      return
    }
    navigate(
      { pathname: location.pathname, search, hash: location.hash },
      { replace: !pendingHistoryNavigation.current }
    )
    pendingHistoryNavigation.current = false
  }, [
    aiOpen,
    buildMode,
    configEditor,
    guideActive,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    navigationFromURL.root,
    page,
    root,
    section
  ])
  const configDotfile =
    section === 'npmrc' ? '.npmrc' : section === 'env' ? '.env' : null
  const content = useWorkbench(
    (state: RootState) =>
      state.workspace.drafts[`${root}:${configDotfile}`] ?? ''
  )
  const configContent = useWorkbench(
    (state: RootState) => state.workspace.robotConfigs[root] ?? ''
  )
  const hasRobotConfig = useWorkbench(
    (state: RootState) => Boolean(root) && root in state.workspace.robotConfigs
  )
  const catalogKind =
    page === 'plugins'
      ? 'apps'
      : page === 'connections'
        ? 'environment'
        : 'modules'
  const { data: catalogData, isFetching: catalogLoading } = useCatalogQuery(
    catalogKind,
    {
      skip: !['plugins', 'connections', 'modules'].includes(page),
      refetchOnMountOrArgChange: true
    }
  )
  // TanStack Query leaves data undefined until the first fetch, and a backend may
  // respond with JSON null for an empty list. Normalise both to an array so
  // render-time .find/.map never touches a null value.
  const catalog = useMemo(() => catalogData ?? [], [catalogData])
  const {
    currentData: localPackages,
    isFetching: packagesLoading,
    error: packagesError,
    refetch: refetchPackages
  } = useLocalPackagesQuery(root, {
    skip: !root || (section !== 'backpack' && page !== 'plugins')
  })
  const {
    data: runtime,
    isFetching: runtimeLoading,
    refetch: refetchRuntime
  } = useRobotRuntimeQuery(root, { skip: !root })
  const { data: pm2Status, refetch: refetchPM2Status } = useRobotPM2StatusQuery(
    root,
    {
      // Always query once a root is selected. Skipping on pm2Configured meant a
      // freshly generated pm2.config.cjs (right after "修复后台运行") never woke
      // the query, so the card stayed on "启动服务" even after PM2 came online.
      skip: !root,
      refetchOnMountOrArgChange: true
    }
  )
  const { data: extensionConfigsData, isLoading: extensionConfigsLoading } =
    usePackageConfigsQuery(root, {
      skip: !root || section !== 'config' || configEditor !== 'visual'
    })
  const extensionConfigs = extensionConfigsData?.items ?? []
  const watchDevelopmentTask =
    !guideActive && page === 'robot' && section === 'runtime'
  const { data: operationTasksData } = useRobotTasksQuery(undefined, {
    skip: !watchDevelopmentTask,
    // Task state is driven by SSE task events (invalidateTags); no polling.
    pollingInterval: 0,
    refetchOnMountOrArgChange: true
  })
  const operationTasks = Array.isArray(operationTasksData)
    ? operationTasksData
    : []
  const [loadRobotTask] = useLazyRobotTaskQuery()
  const [readRobotFile] = useLazyRobotFileQuery()
  const [validateRobot, { data: projectValidation }] =
    useLazyRobotProjectQuery()
  const [startRobotTask] = useStartRobotTaskMutation()
  const [loadAppPort] = useLazyAppPortQuery()
  const [saveAppPort] = useSaveAppPortMutation()
  const [loadTestPort] = useLazyTestPortQuery()
  const [saveTestPort] = useSaveTestPortMutation()
  const { data: botAppPages = [] } = useBotAppPagesQuery(root, {
    skip: !root
  })
  const [writeRobotFile] = useWriteRobotFileMutation()
  const [writePackageConfig] = useWritePackageConfigMutation()
  const [saveRobotLogin] = useSaveRobotLoginMutation()
  const [setAppEnabled] = useSetAppEnabledMutation()
  const [moveApp] = useMoveAppMutation()
  const fileSaveTimers = useRef(
    new Map<
      string,
      {
        timer: number
        save: () => Promise<void>
      }
    >()
  )
  const fileSaveChains = useRef(new Map<string, Promise<void>>())
  const configRevisions = useRef(new Map<string, string>())
  useEffect(
    () => () => {
      fileSaveTimers.current.forEach(({ timer }) => window.clearTimeout(timer))
    },
    []
  )
  return {
    explorerActive,
    setOpenedAuxiliaryTools,
    setExplorerMounted,
    setAuxiliaryTab,
    setAIOpen,
    setMobilePanel,
    markUserNavigation,
    setSystemFeature,
    setSystemWindowFeature,
    setSystemWindows,
    setTaskWindowTarget,
    setPage,
    navigate,
    root,
    page,
    section,
    buildMode,
    configEditor,
    guideActive,
    setExplorerOpen,
    setExplorerFileRequest,
    aiOpen,
    fileSaveTimers,
    fileSaveChains,
    navigationFromURL,
    setConfigEditor,
    developerMode,
    setBuildMode,
    configRevisions,
    setBrowserRequestedURL,
    setBrowserHomeVersion,
    activateFloatingWindow,
    loginDialog,
    startRobotTask,
    setLoginDialog,
    setOperationNotices,
    loadRobotTask,
    writeRobotFile,
    readRobotFile,
    appLaunching,
    setAppLaunching,
    loadAppPort,
    setAppPortValue,
    setAppPortDialog,
    appPortValue,
    setAppPortBusy,
    saveAppPort,
    pendingAppPageID,
    botAppPages,
    setPendingAppPageID,
    testLaunching,
    setTestLaunching,
    loadTestPort,
    setTestPortValue,
    setTestPortDialog,
    testPortValue,
    setTestPortBusy,
    saveTestPort,
    setTestContentOpen,
    setTestMinimized,
    setSection,
    setLiveLoginRequest,
    setLivePortValue,
    setLivePortDialog,
    setLiveContentOpen,
    setLiveMinimized,
    livePortValue,
    setLivePortBusy,
    opsRefreshTimer,
    eventsRef,
    robotListReady,
    projects,
    changeRobotList,
    location,
    environmentChecked,
    catalog,
    catalogTitle,
    setCatalogTitle,
    validateRobot,
    foregroundLogsOpen,
    hasRobotConfig,
    setBusy,
    writePackageConfig,
    saveRobotLogin,
    setDirectoryPickerOpen,
    setInvalidDirectory,
    gitDestination,
    setCloneProgress,
    setCloneStatus,
    setGitCloneOpen,
    refetchPackages,
    setPendingProjectRemoval,
    pendingProjectRemoval,
    localPackages,
    packagesLoading,
    packagesError,
    openBackpackClone,
    busy,
    setAppEnabled,
    moveApp,
    setPendingBackpackRemoval,
    setForegroundLogsOpen,
    setForegroundLogsMinimized,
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
    setupPlugins,
    systemFeature,
    isPluginsLoading,
    isPluginsFetching,
    refetchSetupPlugins,
    taskWindowTarget,
    activeProject,
    projectValidation,
    releaseVersion,
    setReleaseVersion,
    robotListLoading,
    canImport,
    importLegacy,
    openRobotClone,
    foregroundLogsMinimized,
    serviceWebview,
    serviceWebviewMinimized,
    setServiceWebviewMinimized,
    testContentOpen,
    testMinimized,
    liveContentOpen,
    liveMinimized,
    pm2LogsOpen,
    pm2LogsMinimized,
    pm2ProcessesOpen,
    pm2ProcessesMinimized,
    setPM2ProcessesMinimized,
    systemWindows,
    activeSetupPlugins,
    setTerminalOpen,
    guideStepsCollapsed,
    sidebarCollapsed,
    setGuideStepsCollapsed,
    setSidebarCollapsed,
    isCompact,
    workbenchView,
    terminalVisible,
    toggleTerminal,
    catalogLoading,
    setGitProjectSelection,
    mobilePanel,
    setGuideProgressTarget,
    setFileTabsTarget,
    auxiliaryEnabled,
    auxiliaryVisible,
    robotMenuInHeader,
    setRobotNavigationHidden,
    robotNavigationHidden,
    operationNotices,
    pendingBackpackRemoval,
    appPortDialog,
    appPortBusy,
    testPortDialog,
    testPortBusy,
    livePortDialog,
    livePortBusy,
    directoryPickerOpen,
    gitDestinationPickerOpen,
    setGitDestinationPickerOpen,
    setGitDestination,
    gitCloneOpen,
    gitCloneMode,
    cloneProgress,
    cloneStatus,
    systemWindowFeature,
    setGuideStepsTarget,
    setDirectoryTarget,
    activeProjectID,
    openProject,
    auxiliaryTab,
    openedAuxiliaryTools,
    setTerminalToolbarTarget,
    openAuxiliaryTerminal,
    terminalRoot,
    terminalPanel,
    terminalOpen,
    terminalToolbarTarget,
    setTerminalRoot,
    setAuxiliaryDirectoryTarget,
    gitProject,
    isTablet,
    gitDiffTarget,
    fileTabsTarget,
    contentColumn,
    guideStepsTarget,
    guideProgressTarget,
    dshTarget,
    robotScope,
    dshRobotRoots,
    explorerMounted,
    directoryTarget,
    auxiliaryDirectoryTarget,
    explorerFileRequest,
    setGitDiffTarget,
    robotListError,
    retryRobotList,
    windowLayers,
    setServiceWebview,
    pm2LogsMounted,
    setPM2LogsOpen,
    setPM2ProcessesOpen,
    browserHomeVersion,
    browserRequestedURL,
    dataTab,
    invalidDirectory
  } as const
}
