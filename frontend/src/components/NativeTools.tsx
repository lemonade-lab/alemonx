import { invalidate } from '../store/queryClient'
import type { BrowserCommand } from './MiniBrowserWindow'
import { lazy, useCallback, useEffect, useRef, useState } from 'react'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import { EnvironmentFixDialog } from './EnvironmentFixDialog'
import type { Report } from '../features/guide/types'
import { markNativeRuntimeReady } from './nativeWindow'
import {
  useLazyEnvironmentReportQuery,
  useLazyRobotTaskQuery,
  useStartRobotTaskMutation
} from '../store/workspaceApi'
import { EnvironmentPage } from './EnvironmentPage'
import { PM2ProcessesPanel } from './PM2ProcessesPanel'
import { type Check } from './dashboardProjectUtils'
import {
  openNativeRobotTool,
  nativeRobotWindowProps
} from './dashboardWindowUtils'

export const MiniBrowserWindow = lazy(() =>
  import('./MiniBrowserWindow').then(module => ({
    default: module.MiniBrowserWindow
  }))
)

export function NativeBrowserWindow() {
  const [command, setCommand] = useState<BrowserCommand | null>(() => {
    const encoded = new URLSearchParams(window.location.hash.slice(1)).get(
      'command'
    )
    if (!encoded) return null
    try {
      return JSON.parse(encoded) as BrowserCommand
    } catch {
      return null
    }
  })
  const pendingIDs = useRef(new Set(command?.id ? [command.id] : []))
  const [pending, setPending] = useState<BrowserCommand[]>([])
  useEffect(() => {
    const channel = new BroadcastChannel('alx-native-browser')
    const receive = (event: Event) => {
      const next = (event as CustomEvent<BrowserCommand>).detail
      if (!next?.id || pendingIDs.current.has(next.id)) return
      pendingIDs.current.add(next.id)
      setPending(queue => [...queue, next])
    }
    const closeTab = (event: Event) =>
      channel.postMessage((event as CustomEvent<{ id: string }>).detail)
    window.addEventListener('alx:native-browser-command', receive)
    window.addEventListener('alx-browser-tab-closed', closeTab)
    if (window.location.hash)
      history.replaceState(history.state, '', window.location.pathname)
    markNativeRuntimeReady()
    return () => {
      window.removeEventListener('alx:native-browser-command', receive)
      window.removeEventListener('alx-browser-tab-closed', closeTab)
      channel.close()
    }
  }, [])
  useEffect(() => {
    if (!command && pending.length) {
      setCommand(pending[0])
      setPending(queue => queue.slice(1))
    }
  }, [command, pending])
  return (
    <MiniBrowserWindow
      {...nativeRobotWindowProps}
      browserCommand={command}
      onCommandConsumed={id => {
        pendingIDs.current.delete(id)
        setCommand(current => (current?.id === id ? null : current))
      }}
    />
  )
}

export function NativePM2ProcessesWindow({ root }: { root: string }) {
  const [startTask] = useStartRobotTaskMutation()
  const [loadTask] = useLazyRobotTaskQuery()
  const [actionError, setActionError] = useState('')
  const [running, setRunning] = useState(false)
  const inFlight = useRef(false)
  const run = async (action: string, message?: string) => {
    if (inFlight.current) return false
    inFlight.current = true
    setRunning(true)
    setActionError('')
    try {
      if (!root) throw new Error('请先在工作台选择机器人。')
      let task = await startTask({
        root,
        action,
        ...(message ? { message } : {})
      }).unwrap()
      if (action === 'pm2-process-stop' && task.status === 'running')
        return true
      const deadline = Date.now() + 60_000
      while (task.status === 'running' && Date.now() < deadline) {
        await new Promise(resolve => window.setTimeout(resolve, 600))
        task = await loadTask(task.id).unwrap()
      }
      if (task.status === 'running')
        throw new Error('请在任务记录中查看操作进度。')
      if (task.status !== 'completed')
        throw new Error(task.error || task.output || 'PM2 操作未完成。')
      return true
    } catch (reason) {
      setActionError(operationErrorMessage(reason, 'PM2 操作未完成。'))
      return false
    } finally {
      inFlight.current = false
      setRunning(false)
    }
  }
  return (
    <>
      <span role="status" className="sr-only">
        {running ? '正在执行 PM2 任务' : ''}
      </span>
      <PM2ProcessesPanel
        {...nativeRobotWindowProps}
        root={root}
        actionError={actionError}
        onOpenLogs={() => openNativeRobotTool('pm2-logs', root)}
        onRun={run}
      />
    </>
  )
}

export function NativeEnvironment() {
  const [loadReport, { data, isFetching, error }] =
    useLazyEnvironmentReportQuery()
  const [repairCheck, setRepairCheck] = useState<Check | null>(null)
  const report = (data as Report | undefined) ?? null
  const [lastCheck, setLastCheck] = useState('')
  const latest = useRef(0)
  const refresh = useCallback(() => {
    const goalId = 'install'
    const variant = ''
    invalidate([{ type: 'EnvironmentReport', id: `${goalId}:${variant}` }])
    const request = ++latest.current
    void loadReport({ goalId, variant })
      .unwrap()
      .then(() => {
        if (latest.current === request)
          setLastCheck(new Date().toLocaleTimeString())
      })
      .catch(() => {
        // The query error is rendered next to the report.
        if (latest.current === request) setLastCheck('')
      })
  }, [loadReport])
  useEffect(refresh, [refresh])
  return (
    <>
      <EnvironmentPage
        lastCheck={lastCheck}
        report={report}
        checking={isFetching}
        sidebarLayout
        onRefresh={refresh}
        onFix={setRepairCheck}
      />
      {error && (
        <p role="alert" className="px-4 py-2 text-sm text-red-600">
          {operationErrorMessage(error, '环境检查未完成。')}
        </p>
      )}
      {repairCheck && (
        <EnvironmentFixDialog
          check={repairCheck}
          platform={report?.platform}
          onInstalled={refresh}
          onClose={() => setRepairCheck(null)}
        />
      )}
    </>
  )
}
