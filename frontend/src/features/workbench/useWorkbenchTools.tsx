import { useCallback, useEffect } from 'react'
import { writeDashboardNavigation } from '../../lib/dashboardNavigation'
import { createRandomID } from '../../lib/randomId'
import { openNativeWindow } from '../../components/nativeWindow'
import { setDraft, setRobotConfig } from '../../store/workspaceStore'
import { type Page } from '../../components/dashboardProjectUtils'
import { openNativeRobotTool } from '../../components/dashboardWindowUtils'
import { useWorkbenchSession } from './useWorkbenchSession'
import {
  type SystemFeature,
  type AuxiliaryTool,
  openNativePlugin,
  browserOpenCommand,
  browserCloseCommand,
  sendNativeBrowserCommand,
  openNativeRobotApp
} from './workbenchHelpers'

export function useWorkbenchTools({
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
  activateFloatingWindow
}: Pick<
  ReturnType<typeof useWorkbenchSession>,
  | 'explorerActive'
  | 'setOpenedAuxiliaryTools'
  | 'setExplorerMounted'
  | 'setAuxiliaryTab'
  | 'setAIOpen'
  | 'setMobilePanel'
  | 'markUserNavigation'
  | 'setSystemFeature'
  | 'setSystemWindowFeature'
  | 'setSystemWindows'
  | 'setTaskWindowTarget'
  | 'setPage'
  | 'navigate'
  | 'root'
  | 'page'
  | 'section'
  | 'buildMode'
  | 'configEditor'
  | 'guideActive'
  | 'setExplorerOpen'
  | 'setExplorerFileRequest'
  | 'aiOpen'
  | 'fileSaveTimers'
  | 'fileSaveChains'
  | 'navigationFromURL'
  | 'setConfigEditor'
  | 'developerMode'
  | 'setBuildMode'
  | 'configRevisions'
  | 'setBrowserRequestedURL'
  | 'setBrowserHomeVersion'
  | 'activateFloatingWindow'
>) {
  function openAuxiliaryTool(tool: AuxiliaryTool) {
    if (tool === 'git' && !explorerActive) openExplorer()
    setOpenedAuxiliaryTools(current =>
      current.includes(tool) ? current : [...current, tool]
    )
    setExplorerMounted(true)
    setAuxiliaryTab(tool)
  }

  // AI is a content page, not an overlay. Any normal navigation must leave it
  // first so the control card always works.
  function closeTemporaryContentPage() {
    setAIOpen(false)
  }
  function selectPage(nextPage: Page) {
    setMobilePanel(null)
    markUserNavigation()
    closeTemporaryContentPage()
    setSystemFeature(null)
    setSystemWindowFeature(null)
    setSystemWindows({})
    setTaskWindowTarget(null)
    setPage(nextPage)
  }
  function leaveGuideForTool(dshOpen: boolean) {
    navigate({
      pathname: '/dashboard/robot',
      search: writeDashboardNavigation('', {
        root,
        page,
        section,
        buildMode,
        configEditor,
        dshOpen
      })
    })
  }

  function openAI() {
    setMobilePanel(null)
    if (guideActive) leaveGuideForTool(true)
    else markUserNavigation()
    setExplorerOpen(false)
    setExplorerFileRequest(null)
    setAIOpen(true)
  }
  const revealExplorer = useCallback(() => {
    setMobilePanel(null)
    setAIOpen(false)
    if (!explorerActive) setAuxiliaryTab(null)
    setExplorerMounted(true)
    setExplorerOpen(true)
  }, [
    explorerActive,
    setAIOpen,
    setAuxiliaryTab,
    setExplorerMounted,
    setExplorerOpen,
    setMobilePanel
  ])

  function openExplorer() {
    if (guideActive) leaveGuideForTool(false)
    else if (aiOpen) markUserNavigation()
    revealExplorer()
  }

  function openRobotFileEditor(path: string) {
    if (!root) return
    openExplorer()
    setAuxiliaryTab(null)
    const key = `${root}:${path}`
    const scheduled = fileSaveTimers.current.get(key)
    if (scheduled) {
      window.clearTimeout(scheduled.timer)
      void scheduled.save()
    }
    const saving = fileSaveChains.current.get(key)
    const request = { root, path, pendingSave: Boolean(saving) }
    setExplorerFileRequest(request)
    if (saving)
      void saving.then(() => {
        setExplorerFileRequest(current =>
          current === request ? { root, path } : current
        )
      })
  }

  useEffect(() => {
    if (
      guideActive ||
      !root ||
      (navigationFromURL.root && navigationFromURL.root !== root)
    )
      return
    if (page === 'robot' && section === 'config' && configEditor === 'text') {
      setConfigEditor('visual')
      revealExplorer()
      setExplorerFileRequest({ root, path: 'alemon.config.yaml' })
    } else if (developerMode && page === 'build' && buildMode === 'manifest') {
      setBuildMode('git')
      revealExplorer()
      setExplorerFileRequest({ root, path: 'package.json' })
    }
  }, [
    buildMode,
    configEditor,
    developerMode,
    guideActive,
    navigationFromURL.root,
    page,
    revealExplorer,
    root,
    section,
    setBuildMode,
    setConfigEditor,
    setExplorerFileRequest
  ])

  function syncEditedRobotFile(
    targetRoot: string,
    path: string,
    content: string,
    revision: string
  ) {
    if (path === 'alemon.config.yaml') {
      configRevisions.current.set(targetRoot, revision)
      setRobotConfig({ root: targetRoot, content })
    } else if (path === '.env' || path === '.npmrc') {
      setDraft({ key: `${targetRoot}:${path}`, content })
    }
  }
  function openOperationTask(taskRoot: string, taskId: string) {
    if (openNativeRobotTool('tasks', taskRoot, taskId)) return
    setTaskWindowTarget({
      root: taskRoot,
      id: taskId,
      revision: createRandomID()
    })
    selectSystemFeature('tasks')
  }
  function closeSystemWindow(feature: SystemFeature) {
    setSystemWindows(current => {
      const remaining = { ...current }
      delete remaining[feature]
      return remaining
    })
    setSystemWindowFeature(current => (current === feature ? null : current))
    if (feature === 'tasks') setTaskWindowTarget(null)
  }
  function selectSystemFeature(
    nextFeature: SystemFeature,
    resetBrowserHome = nextFeature === 'browser'
  ) {
    if (
      nextFeature === 'data' ||
      nextFeature === 'browser' ||
      nextFeature === 'plugins'
    ) {
      if (openNativeWindow(nextFeature)) return
    }
    if (nextFeature === 'environment' || nextFeature === 'tasks') {
      if (openNativeRobotTool(nextFeature, root)) return
    }
    if (
      nextFeature.startsWith('setup:') &&
      openNativePlugin(nextFeature.slice(6))
    )
      return
    closeTemporaryContentPage()
    setSystemFeature(null)
    if (nextFeature === 'browser' && resetBrowserHome) {
      setBrowserRequestedURL(null)
      setBrowserHomeVersion(version => version + 1)
    }
    setSystemWindowFeature(nextFeature)
    setSystemWindows(current => ({
      ...current,
      [nextFeature]: { minimized: false }
    }))
    activateFloatingWindow(`system:${nextFeature}`)
  }
  function openMiniBrowser(
    url: string,
    tabID?: string,
    newTab = false,
    preserveCurrentFeature = false
  ) {
    const command = browserOpenCommand(url, tabID, newTab)
    if (sendNativeBrowserCommand(command)) return
    setBrowserRequestedURL(command)
    if (preserveCurrentFeature) {
      // A system-plugin URL is delegated to the browser, but its panel must
      // remain mounted so ALXHost keeps its lifecycle and close(id) handle.
      setSystemWindowFeature('browser')
      setSystemWindows(current => ({
        ...current,
        browser: { minimized: false }
      }))
      activateFloatingWindow('system:browser')
      return
    }
    selectSystemFeature('browser', false)
  }
  // Workbench routes are application documents, not user-entered URLs. They
  // must bypass URL completion, LAN/public classification and HTTP proxying.
  function openWorkbenchBrowserPage(path: string, tabID?: string) {
    if (openNativeRobotApp(path)) return
    const command = {
      ...browserOpenCommand(path, tabID, true),
      source: 'workbench' as const
    }
    if (sendNativeBrowserCommand(command)) return
    setBrowserRequestedURL(command)
    selectSystemFeature('browser', false)
  }
  function closeMiniBrowserTab(tabID: string) {
    const command = browserCloseCommand(tabID)
    if (!sendNativeBrowserCommand(command)) setBrowserRequestedURL(command)
  }
  return {
    openWorkbenchBrowserPage,
    closeTemporaryContentPage,
    selectPage,
    openRobotFileEditor,
    openOperationTask,
    closeSystemWindow,
    selectSystemFeature,
    openMiniBrowser,
    closeMiniBrowserTab,
    leaveGuideForTool,
    openAuxiliaryTool,
    openAI,
    openExplorer,
    syncEditedRobotFile
  } as const
}
