import { useCallback, useEffect } from 'react'
import { createRandomID } from '../../lib/randomId'
import { operationErrorMessage } from '../../lib/operationErrorMessage'
import { type HostToast } from '../../components/PluginHostUi'
import { setDraft, setRobotConfig } from '../../store/workspaceStore'
import { openNativeRobotTool } from '../../components/dashboardWindowUtils'
import { useWorkbenchSession } from '../workbench/useWorkbenchSession'
import { useWorkbenchTools } from '../workbench/useWorkbenchTools'
import { robotAppToken } from '../../lib/robotPaths'
import { type Props } from '../workbench/workbenchHelpers'

export function useRobotActions(
  {
    loginDialog,
    startRobotTask,
    setLoginDialog,
    setOperationNotices,
    fileSaveChains,
    loadRobotTask,
    writeRobotFile,
    configRevisions,
    readRobotFile,
    root,
    fileSaveTimers,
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
    activateFloatingWindow,
    markUserNavigation,
    setPage,
    setSection,
    setLiveLoginRequest,
    setLivePortValue,
    setLivePortDialog,
    setLiveContentOpen,
    setLiveMinimized,
    livePortValue,
    setLivePortBusy,
    navigationFromURL
  }: Pick<
    ReturnType<typeof useWorkbenchSession>,
    | 'loginDialog'
    | 'startRobotTask'
    | 'setLoginDialog'
    | 'setOperationNotices'
    | 'fileSaveChains'
    | 'loadRobotTask'
    | 'writeRobotFile'
    | 'configRevisions'
    | 'readRobotFile'
    | 'root'
    | 'fileSaveTimers'
    | 'appLaunching'
    | 'setAppLaunching'
    | 'loadAppPort'
    | 'setAppPortValue'
    | 'setAppPortDialog'
    | 'appPortValue'
    | 'setAppPortBusy'
    | 'saveAppPort'
    | 'pendingAppPageID'
    | 'botAppPages'
    | 'setPendingAppPageID'
    | 'testLaunching'
    | 'setTestLaunching'
    | 'loadTestPort'
    | 'setTestPortValue'
    | 'setTestPortDialog'
    | 'testPortValue'
    | 'setTestPortBusy'
    | 'saveTestPort'
    | 'setTestContentOpen'
    | 'setTestMinimized'
    | 'activateFloatingWindow'
    | 'markUserNavigation'
    | 'setPage'
    | 'setSection'
    | 'setLiveLoginRequest'
    | 'setLivePortValue'
    | 'setLivePortDialog'
    | 'setLiveContentOpen'
    | 'setLiveMinimized'
    | 'livePortValue'
    | 'setLivePortBusy'
    | 'navigationFromURL'
  >,
  {
    openWorkbenchBrowserPage,
    closeTemporaryContentPage
  }: Pick<
    ReturnType<typeof useWorkbenchTools>,
    'openWorkbenchBrowserPage' | 'closeTemporaryContentPage'
  >,
  { defaultPage }: Pick<Props, 'defaultPage'>
) {
  const stopLoginRobot = async () => {
    const current = loginDialog
    if (!current) return
    try {
      // A QR challenge can originate from a PM2 process as well as a local
      // foreground process. Stop both scopes; the inactive one is a no-op.
      const pm2Task = await startRobotTask({
        root: current.root,
        action: 'pm2-stop-project'
      }).unwrap()
      if (pm2Task.status === 'running') await waitForRobotTask(pm2Task.id)
      await startRobotTask({ root: current.root, action: 'dev-stop' }).unwrap()
    } finally {
      setLoginDialog(null)
    }
  }
  const showOperationNotice = (
    message: string,
    type: HostToast['type'] = 'info',
    title?: string
  ) => {
    const trimmedMessage = message.trim()
    const conciseMessage =
      trimmedMessage.length > 480
        ? `${trimmedMessage.slice(0, 480).trimEnd()}…\n请在任务记录中查看详情。`
        : trimmedMessage
    setOperationNotices(items => [
      ...items.slice(-4),
      {
        id: createRandomID(),
        kind: 'notification',
        type,
        title:
          title ||
          (type === 'error'
            ? '操作未完成'
            : type === 'success'
              ? '操作完成'
              : '提示'),
        message: conciseMessage,
        duration: type === 'error' ? 8000 : 4500
      }
    ])
  }
  const dismissOperationNotice = useCallback(
    (id: string) =>
      setOperationNotices(items => items.filter(item => item.id !== id)),
    [setOperationNotices]
  )
  const showTaskNotice = (
    taskId: string,
    taskRoot: string,
    message: string,
    type: HostToast['type'] = 'info'
  ) => {
    setOperationNotices(items => [
      ...items.filter(item => item.id !== taskId).slice(-4),
      {
        id: taskId,
        kind: type === 'error' ? 'notification' : 'message',
        type,
        title: message,
        duration: type === 'error' ? 8000 : 4500,
        actionLabel: '查看任务',
        taskRoot
      }
    ])
  }
  const queueFileSave = <T,>(key: string, operation: () => Promise<T>) => {
    const previous = fileSaveChains.current.get(key) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(operation)
    const completed = next.then(
      () => undefined,
      () => undefined
    )
    fileSaveChains.current.set(key, completed)
    void completed.finally(() => {
      if (fileSaveChains.current.get(key) === completed)
        fileSaveChains.current.delete(key)
    })
    return next
  }
  // All alemon.config.yaml mutations share one queue per robot. Several panels
  // edit different parts of this same file, so letting their requests race can
  // make a later response overwrite a value saved by another panel.
  const queueConfigSave = <T,>(
    targetRoot: string,
    operation: () => Promise<T>
  ) => queueFileSave(`${targetRoot}:alemon.config.yaml`, operation)
  const waitForRobotTask = (
    taskID: string,
    options: {
      appReady?: boolean
      testReady?: boolean
      timeoutMs?: number
      readyProbe?: () => Promise<boolean>
      onTask?: (task: {
        status?: string
        progress?: number
        path?: string
        output?: string
        error?: string
      }) => void
    } = {}
  ) =>
    new Promise<{
      status?: string
      progress?: number
      path?: string
      output?: string
      error?: string
    }>((resolve, reject) => {
      let settled = false
      const timeout = window.setTimeout(
        () => {
          // app-ready/test-ready is an edge event. If the process bound its port
          // between the POST response and listener registration, the event may
          // already be gone while the task snapshot correctly remains running.
          // Probe once more before showing a failure to the user.
          if (options.readyProbe) {
            void options
              .readyProbe()
              .then(ready => {
                if (ready) finish()
                else
                  finish(
                    new Error(
                      options.appReady
                        ? '应用端口在等待期内未就绪。'
                        : '测试服务端口在等待期内未就绪。'
                    )
                  )
              })
              .catch(() =>
                finish(
                  new Error(
                    options.appReady
                      ? '应用端口在等待期内未就绪。'
                      : '测试服务端口在等待期内未就绪。'
                  )
                )
              )
            return
          }
          finish(new Error('任务事件连接超时。'))
        },
        options.timeoutMs ??
          (options.appReady || options.testReady ? 45_000 : 30 * 60 * 1000)
      )
      const finish = (
        reason?: Error,
        task?: Parameters<NonNullable<typeof options.onTask>>[0]
      ) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        window.removeEventListener('alx:unified-event', onEvent)
        if (reason) reject(reason)
        else resolve(task ?? {})
      }
      const settleTask = (
        task: Parameters<NonNullable<typeof options.onTask>>[0]
      ) => {
        if (task.status === 'running') return
        options.onTask?.(task)
        if (task.status === 'failed' || task.status === 'cancelled') {
          finish(
            new Error(
              task.error ||
                (task.status === 'cancelled' ? '任务已取消。' : '操作未完成。')
            )
          )
          return
        }
        if (options.appReady || options.testReady) {
          finish(new Error('应用进程在端口就绪前结束。'))
          return
        }
        finish(undefined, task)
      }
      const onEvent = (event: Event) => {
        try {
          const envelope = (
            event as CustomEvent<{ topic?: string; data?: unknown }>
          ).detail
          if (envelope?.topic !== 'robot') return
          const payload = envelope.data as {
            type?: string
            taskId?: string
            text?: string
            task?: Parameters<NonNullable<typeof options.onTask>>[0]
          }
          if (payload.taskId !== taskID) return
          if (payload.type === 'app-ready' && options.appReady) {
            finish()
            return
          }
          if (payload.type === 'app-failed' && options.appReady) {
            finish(new Error(payload.text || '应用服务未能启动。'))
            return
          }
          if (payload.type === 'test-ready' && options.testReady) {
            finish()
            return
          }
          if (payload.type === 'test-failed' && options.testReady) {
            finish(new Error(payload.text || '测试服务未能启动。'))
            return
          }
          if (payload.type !== 'task' || !payload.task) return
          settleTask(payload.task)
        } catch {
          // Ignore malformed frames and rely on EventSource reconnection.
        }
      }
      window.addEventListener('alx:unified-event', onEvent)
      // A stop can finish before its HTTP response reaches the browser. Read
      // the authoritative snapshot after installing the listener so that race
      // cannot leave the whole panel in its global busy state.
      void loadRobotTask(taskID, true)
        .unwrap()
        .then(settleTask)
        .catch(() => {})
      if (options.readyProbe)
        void options.readyProbe().then(ready => {
          if (ready) finish()
        })
    })
  const persistFile = async (
    targetRoot: string,
    targetFile: string,
    nextContent: string
  ) => {
    try {
      const result = await writeRobotFile({
        root: targetRoot,
        file: targetFile,
        content: nextContent,
        ...(targetFile === 'alemon.config.yaml' &&
        configRevisions.current.get(targetRoot)
          ? { expectedRevision: configRevisions.current.get(targetRoot) }
          : {})
      }).unwrap()
      if (targetFile === 'alemon.config.yaml' && result.revision)
        configRevisions.current.set(targetRoot, result.revision)
      if (targetFile === 'alemon.config.yaml')
        setRobotConfig({ root: targetRoot, content: nextContent })
      else
        setDraft({
          key: `${targetRoot}:${targetFile}`,
          content: nextContent
        })
    } catch (reason) {
      // Keep the user's in-memory draft intact, but refresh the server-side
      // revision so a deliberate next save can be based on current content.
      if (
        targetFile === 'alemon.config.yaml' &&
        (reason as { status?: number })?.status === 409
      ) {
        try {
          const latest = await readRobotFile(
            { root: targetRoot, file: targetFile },
            true
          ).unwrap()
          if (latest.revision)
            configRevisions.current.set(targetRoot, latest.revision)
        } catch {
          // The original conflict notification below remains useful offline.
        }
      }
      showOperationNotice(
        operationErrorMessage(reason, `${targetFile} 自动保存失败。`),
        'error',
        '自动保存失败'
      )
    }
  }
  const updateFileContent = (targetFile: string, nextContent: string) => {
    if (!root) return
    if (targetFile === 'alemon.config.yaml')
      setRobotConfig({ root, content: nextContent })
    else setDraft({ key: `${root}:${targetFile}`, content: nextContent })
    const key = `${root}:${targetFile}`
    const activeTimer = fileSaveTimers.current.get(key)
    if (activeTimer) window.clearTimeout(activeTimer.timer)
    const save = () => {
      fileSaveTimers.current.delete(key)
      return queueFileSave(key, () =>
        persistFile(root, targetFile, nextContent)
      )
    }
    fileSaveTimers.current.set(key, {
      timer: window.setTimeout(() => void save(), 500),
      save
    })
  }
  // “应用”只启动前台 app 脚本。开发模式由运行面板单独控制，不能因为打开
  // WebView 而被隐式启用。
  const openApp = async () => {
    if (!root || appLaunching) return
    setAppLaunching(true)
    try {
      const info = await loadAppPort(root, true).unwrap()
      if (info.configured) {
        await launchApp()
      } else {
        setAppPortValue(String(info.port))
        setAppPortDialog(true)
      }
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '无法读取应用端口。'),
        'error'
      )
    } finally {
      setAppLaunching(false)
    }
  }
  const confirmAppPort = async () => {
    if (!root) return
    const port = Number(appPortValue.trim())
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      showOperationNotice('应用端口应为 1-65535 之间的整数。', 'warning')
      return
    }
    setAppPortBusy(true)
    try {
      await queueConfigSave(root, () => saveAppPort({ root, port }).unwrap())
      await refreshConfigDraft()
      setAppPortDialog(false)
      // Launch happens after the dialog closes; reflect it on the toolbar icon.
      setAppLaunching(true)
      await launchApp()
      if (pendingAppPageID) {
        const selectedPage = botAppPages.find(
          item => item.id === pendingAppPageID
        )
        openWorkbenchBrowserPage(
          selectedPage
            ? `/api/v1/robot/webview/${robotAppToken(root)}/${selectedPage.id}/`
            : `/api/v1/robot/app/${robotAppToken(root)}/`
        )
        setPendingAppPageID('')
      }
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '应用端口保存失败。'),
        'error'
      )
    } finally {
      setAppPortBusy(false)
      setAppLaunching(false)
    }
  }
  const launchApp = async () => {
    if (!root) return
    try {
      // If the app is already serving, render it in-page instead of starting
      // another dev/app process (which would conflict with the running one).
      if (await checkAppReachable()) {
        openWorkbenchBrowserPage(`/api/v1/robot/app/${robotAppToken(root)}/`)
        return
      }
      const task = await startRobotTask({
        root,
        action: 'app-open',
        ready: 'app'
      }).unwrap()
      await waitForRobotTask(task.id, {
        appReady: true,
        readyProbe: checkAppReachable
      })
      const portInfo = await loadAppPort(root, true).unwrap()
      if (portInfo.drifted)
        showOperationNotice(
          `应用端口已从 ${portInfo.configuredPort} 自动调整为 ${portInfo.actualPort}。`,
          'warning',
          '端口已调整'
        )
      openWorkbenchBrowserPage(`/api/v1/robot/app/${robotAppToken(root)}/`)
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '应用启动失败。'),
        'error'
      )
    }
  }
  const checkAppReachable = async () => {
    try {
      const response = await fetch(
        `/api/v1/robot/app-port?${new URLSearchParams({ root, probe: '1' })}`
      )
      const data = (await response.json()) as { reachable?: boolean }
      return response.ok && data.reachable === true
    } catch {
      return false
    }
  }
  // "测试" = 隔离的 testone 沙盒：后台临时嗅探空闲端口并用临时无 login
  // 配置启动，testone 的 /testone WebSocket 由后端同源代理，用户无需配置
  // 任何端口或登录，也不会影响机器人原有的运行形态。
  const openTest = async () => {
    if (!root || testLaunching) return
    setTestLaunching(true)
    try {
      const info = await loadTestPort(root, true).unwrap()
      if (info.configured) {
        await launchTest()
      } else {
        setTestPortValue(String(info.port))
        setTestPortDialog(true)
      }
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '测试台启动失败。'),
        'error'
      )
    } finally {
      setTestLaunching(false)
    }
  }
  const confirmTestPort = async () => {
    if (!root) return
    const port = Number(testPortValue.trim())
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      showOperationNotice('服务端口应为 1-65535 之间的整数。', 'warning')
      return
    }
    setTestPortBusy(true)
    try {
      await queueConfigSave(root, () => saveTestPort({ root, port }).unwrap())
      await refreshConfigDraft()
      setTestPortDialog(false)
      setTestLaunching(true)
      await launchTest()
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '服务端口保存失败。'),
        'error'
      )
    } finally {
      setTestPortBusy(false)
      setTestLaunching(false)
    }
  }
  const launchTest = async () => {
    if (!root) return
    try {
      // If the sandbox service is already serving, open the test center
      // instead of starting another dev/app process.
      if (await checkTestReachable()) {
        if (openNativeRobotTool('test', root)) return
        setTestContentOpen(true)
        setTestMinimized(false)
        activateFloatingWindow('test')
        return
      }
      const task = await startRobotTask({
        root,
        action: 'app',
        ready: 'test'
      }).unwrap()
      await waitForRobotTask(task.id, { testReady: true })
      const portInfo = await loadTestPort(root, true).unwrap()
      if (portInfo.drifted)
        showOperationNotice(
          `服务端口已从 ${portInfo.configuredPort} 自动调整为 ${portInfo.actualPort}。`,
          'warning',
          '端口已调整'
        )
      if (openNativeRobotTool('test', root)) return
      setTestContentOpen(true)
      setTestMinimized(false)
      activateFloatingWindow('test')
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '测试服务启动失败。'),
        'error'
      )
    }
  }
  const checkTestReachable = async () => {
    try {
      const response = await fetch(
        `/api/v1/robot/test-port?${new URLSearchParams({ root, probe: '1' })}`
      )
      const data = (await response.json()) as { reachable?: boolean }
      return response.ok && data.reachable === true
    } catch {
      return false
    }
  }
  const requestLiveLogin = () => {
    markUserNavigation()
    closeTemporaryContentPage()
    setPage('robot')
    setSection('runtime')
    setLiveLoginRequest(value => value + 1)
  }
  const openLive = async () => {
    if (!root) return
    try {
      const info = await loadTestPort(root, true).unwrap()
      if (!info.configured) {
        setLivePortValue(String(info.port))
        setLivePortDialog(true)
        return
      }
      // Open the chat window even when the CBP endpoint is temporarily
      // unreachable. Its own connection state explains what is wrong, while
      // attempting to start again here conflicts with an existing robot
      // process and prevents the user from seeing the chat window at all.
      if (openNativeRobotTool('live', root)) return
      setLiveContentOpen(true)
      setLiveMinimized(false)
      activateFloatingWindow('live')
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '在线聊天不可用。'),
        'error'
      )
    }
  }
  const confirmLivePort = async () => {
    if (!root) return
    const port = Number(livePortValue.trim())
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      showOperationNotice('CBP 服务端口应为 1-65535 之间的整数。', 'warning')
      return
    }
    setLivePortBusy(true)
    try {
      await queueConfigSave(root, () => saveTestPort({ root, port }).unwrap())
      await refreshConfigDraft()
      setLivePortDialog(false)
      requestLiveLogin()
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, 'CBP 服务端口保存失败。'),
        'error'
      )
    } finally {
      setLivePortBusy(false)
    }
  }
  const refreshConfigDraft = async () => {
    if (!root) return
    const result = await readRobotFile(
      { root, file: 'alemon.config.yaml' },
      true
    ).unwrap()
    if (result.revision) configRevisions.current.set(root, result.revision)
    setRobotConfig({
      root,
      content: result.output ?? ''
    })
  }

  useEffect(() => {
    if (defaultPage === 'robot' && !navigationFromURL.hasPage) setPage('robot')
  }, [defaultPage, navigationFromURL.hasPage, setPage])
  return {
    showOperationNotice,
    queueConfigSave,
    showTaskNotice,
    waitForRobotTask,
    refreshConfigDraft,
    updateFileContent,
    openApp,
    openTest,
    openLive,
    dismissOperationNotice,
    stopLoginRobot,
    confirmAppPort,
    confirmTestPort,
    confirmLivePort
  } as const
}
