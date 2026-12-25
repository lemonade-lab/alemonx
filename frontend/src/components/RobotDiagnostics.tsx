import { RefreshButton } from './RefreshButton'
import { useEffect, useState } from 'react'
import {
  useRobotDiagnosticLogsQuery,
  useRobotDiagnosticTaskQuery,
  useSetRobotMonitoringMutation,
  useRobotDiagnosticsQuery
} from '../store/workspaceApi'
import { Button } from './Button'
import { Modal } from './Modal'

const pm2Status = {
  unavailable: '无法读取',
  daemon_offline: '守护进程离线',
  unregistered: '当前项目未登记',
  registered: '已登记'
}

const taskStatus: Record<string, string> = {
  running: '运行中',
  completed: '已完成',
  failed: '失败',
  stopped: '已停止',
  cancelled: '已取消',
  interrupted: '执行结果未知',
  online: '在线',
  launching: '启动中',
  errored: '异常'
}

const tcpLabels: Record<string, string> = {
  reachable: '可达',
  unreachable: '未连通'
}
const ownerLabels: Record<string, string> = {
  project: '本机器人',
  other: '其他进程'
}
const readinessLabels: Record<string, string> = {
  ready: '已就绪',
  not_ready: '未就绪'
}
const platformLabels: Record<string, string> = {
  connected: '已连接',
  disconnected: '未连接'
}

const timestamp = (value: string) => new Date(value).toLocaleString()

export function RobotDiagnostics({ root }: { root: string }) {
  const [open, setOpen] = useState(false)
  const [taskId, setTaskId] = useState('')
  const [logSource, setLogSource] = useState<'' | 'all' | 'err'>('')
  const {
    currentData: report,
    isFetching,
    isError,
    refetch
  } = useRobotDiagnosticsQuery(root, {
    skip: !open,
    refetchOnMountOrArgChange: true
  })
  const {
    currentData: task,
    isFetching: loadingTask,
    isError: taskError
  } = useRobotDiagnosticTaskQuery({ root, taskId }, { skip: !open || !taskId })

  const {
    currentData: logs,
    isFetching: loadingLogs,
    error: logError,
    refetch: refreshLogs
  } = useRobotDiagnosticLogsQuery(
    { root, source: logSource || 'all' },
    { skip: !open || !logSource, refetchOnMountOrArgChange: true }
  )

  const [setMonitoring, monitoringChange] = useSetRobotMonitoringMutation()
  const monitoring = report?.monitoring
  const [copyResult, setCopyResult] = useState('')
  useEffect(() => {
    if (!open) return
    const refresh = () => void refetch()
    window.addEventListener('alx:ops-changed', refresh)
    return () => window.removeEventListener('alx:ops-changed', refresh)
  }, [open, refetch])

  const copySummary = async () => {
    if (!report) return
    const summary = {
      root, observedAt: report.observedAt,
      pm2: report.pm2, platform: report.platformConnection.state,
      ports: report.ports.map(port => ({ port: port.port, tcp: port.tcp.state })),
      findings: report.findings.map(item => item.code),
      incidents: monitoring?.incidents.map(({ id, occurrences, lastSeen }) => ({ id, occurrences, lastSeen }))
    }
    try {
      await navigator.clipboard.writeText(JSON.stringify(summary, null, 2))
      setCopyResult('已复制诊断摘要，未包含日志正文或登录配置。')
    } catch {
      setCopyResult('无法访问剪贴板，请允许浏览器复制后重试。')
    }
  }
  const close = () => {
    monitoringChange.reset()
    setCopyResult('')
    setTaskId('')
    setLogSource('')
    setOpen(false)
  }

  return (
    <>
      <Button disabled={!root} onClick={() => setOpen(true)}>
        生产诊断
      </Button>
      <Modal open={open} onClose={close} ariaLabel="生产诊断">
        <section className="modal-surface grid max-h-[calc(100dvh-48px)] w-full max-w-2xl gap-4 overflow-auto">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-base font-semibold">生产诊断</h2>
            <div className="flex gap-2">
              <RefreshButton
                label="刷新"
                onClick={() => void refetch()}
                busy={isFetching}
              />
              <Button onClick={close}>关闭</Button>
            </div>
          </header>
          {isFetching && <p role="status">正在检查运行状态…</p>}
          {isError && <p role="alert">无法读取机器人诊断，请刷新重试。</p>}
          {report && (
            <>
              <div className="grid gap-1.5 text-sm">
                <p className="text-(--theme-text-muted)">
                  采集时间 {timestamp(report.observedAt)}
                </p>
                {report.project && (
                  <p>
                    {report.project.name} {report.project.version}
                  </p>
                )}
                <p>
                  工作台本机运行{' '}
                  {report.localRuntime
                    ? taskStatus[report.localRuntime.status] ||
                      report.localRuntime.status
                    : '暂无本机运行记录'}
                </p>
                <p>PM2 {pm2Status[report.pm2.state]}</p>
                {report.pm2.processes.map(process => (
                  <p key={process.id}>
                    {process.name} ·{' '}
                    {taskStatus[process.status] || process.status}
                    {process.pid > 0 && ` · PID ${process.pid}`}
                    {' · '}重启 {process.restarts} 次
                  </p>
                ))}
                <p>
                  平台连接{' '}
                  {platformLabels[report.platformConnection?.state] || '未知'}
                </p>
                {report.ports.map(port => (
                  <div
                    key={port.kind}
                    className="grid gap-1 rounded-md border border-(--theme-border-default) p-2"
                  >
                    <p>
                      {port.label}
                      {port.configuredPort && ` · 配置 ${port.configuredPort}`}
                      {port.actualPort
                        ? ` · 实际 ${port.actualPort}`
                        : ` · 检测 ${port.port}`}
                    </p>
                    <p>
                      TCP {tcpLabels[port.tcp?.state] || '未知'} · 归属{' '}
                      {ownerLabels[port.ownership?.state] || '未知'} · 应用就绪{' '}
                      {readinessLabels[port.applicationReadiness?.state] ||
                        '未知'}
                      {port.httpStatus && ` · HTTP ${port.httpStatus}`}
                    </p>
                  </div>
                ))}
              </div>
              <section className="grid gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700" aria-label="运行监控">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="m-0 text-sm font-semibold">运行监控</h3>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void copySummary()}>复制诊断摘要</Button>
                    {monitoring && !monitoring.unavailable && (
                      <Button
                        disabled={monitoringChange.isLoading || isFetching || isError}
                        onClick={() => void setMonitoring({ root, enabled: !monitoring.enabled })}
                      >
                        {monitoringChange.isLoading ? '保存中…' : monitoring.enabled ? '关闭监控' : '启用监控'}
                      </Button>
                    )}
                  </div>
                </div>
                {copyResult && <p role="status">{copyResult}</p>}
                {monitoringChange.isError && <p role="alert">保存监控设置失败，请重试。</p>}
                {!monitoring || monitoring.unavailable ? (
                  <p role="alert">监控记录暂不可用，请刷新重试。</p>
                ) : (
                  <>
                    <p className="text-(--theme-text-muted)">
                      {monitoring.running ? '正在采集 PM2 异常' : monitoring.enabled ? '已启用，采集器尚未运行' : '已关闭，保留历史记录'}
                      {monitoring.webhook ? ' · 已配置 Webhook 通知' : ' · 仅在工作台记录'}
                    </p>
                    <p className="text-xs">仅记录和通知，不会调用 AI、修改文件或重启进程。</p>
                    {monitoring.total > 0 ? (
                      <>
                        <h4 className="m-0 text-sm">近期异常（共 {monitoring.total} 条）</h4>
                        {monitoring.incidents.map(item => (
                          <details key={item.id} className="min-w-0 break-all">
                            <summary className="cursor-pointer">
                              {item.process} · {item.occurrences} 次 · {timestamp(item.lastSeen)}
                            </summary>
                            <p className="whitespace-pre-wrap">{item.sample}</p>
                            <p className="text-xs">首次记录 {timestamp(item.firstSeen)} · {item.id}</p>
                          </details>
                        ))}
                        <p className="text-xs">可通过工作台 MCP 的 alemonjs_get_robot_incident 查询异常详情。</p>
                      </>
                    ) : <p>暂无异常记录。</p>}
                  </>
                )}
              </section>
              {report.findings.length > 0 && (
                <ul className="list-disc pl-5 text-sm">
                  {report.findings.map((finding, index) => (
                    <li key={`${finding.code}-${index}`}>{finding.message}</li>
                  ))}
                  {report.preflight?.missing.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              )}
              <div className="grid gap-2 text-sm">
                <div className="flex items-center justify-between">
                  <h3 className="m-0 text-sm font-semibold">近期操作</h3>
                  <Button
                    aria-pressed={Boolean(logSource)}
                    onClick={() =>
                      setLogSource(current => (current ? '' : 'all'))
                    }
                  >
                    {logSource ? '收起 PM2 日志' : '查看 PM2 日志'}
                  </Button>
                </div>
                {logSource && (
                  <div className="grid gap-2 rounded-md border border-(--theme-border-default) p-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        aria-pressed={logSource === 'all'}
                        onClick={() => setLogSource('all')}
                      >
                        全部
                      </Button>
                      <Button
                        aria-pressed={logSource === 'err'}
                        onClick={() => setLogSource('err')}
                      >
                        仅 stderr
                      </Button>
                      <RefreshButton
                        label="刷新日志"
                        disabled={loadingLogs}
                        onClick={() => void refreshLogs()}
                      />
                    </div>
                    {loadingLogs && <p role="status">正在读取 PM2 日志…</p>}
                    {logError && (
                      <p role="alert">
                        {(logError as { data?: { error?: string } }).data
                          ?.error || '无法读取 PM2 日志。'}
                      </p>
                    )}
                    {logs && (
                      <>
                        {(logs.truncated || logs.hasOlder) && (
                          <p>显示最近的匹配日志。</p>
                        )}
                        {logs.lines.length === 0 ? (
                          <p>没有匹配的日志。</p>
                        ) : (
                          <pre className="m-0 max-h-56 overflow-auto whitespace-pre-wrap break-words text-xs">
                            {logs.lines
                              .map(line => `[${line.source}] ${line.text}`)
                              .join('\n')}
                          </pre>
                        )}
                      </>
                    )}
                  </div>
                )}
                {report.recentOperations.length === 0 && <p>暂无操作记录。</p>}
                {report.recentOperations.map(operation => (
                  <button
                    key={operation.id}
                    type="button"
                    aria-pressed={taskId === operation.id}
                    className="secondary-button justify-start whitespace-normal text-left"
                    onClick={() =>
                      setTaskId(current =>
                        current === operation.id ? '' : operation.id
                      )
                    }
                  >
                    {operation.action} ·{' '}
                    {taskStatus[operation.status] || operation.status}
                    {' · '}
                    {timestamp(operation.createdAt)}
                  </button>
                ))}
                {loadingTask && <p role="status">正在读取操作详情…</p>}
                {taskError && <p role="alert">无法读取这条操作记录。</p>}
                {task && (
                  <div className="grid gap-2 rounded-md border border-(--theme-border-default) p-3">
                    <p className="break-all font-mono text-xs">{task.id}</p>
                    {task.account && <p>发起账户 {task.account}</p>}
                    {task.root && <p className="break-all">目标机器人 {task.root}</p>}
                    {task.finishedAt && (
                      <p>
                        {taskStatus[task.status] || task.status} ·{' '}
                        {timestamp(task.finishedAt)}
                      </p>
                    )}
                    {task.error && (
                      <p className="break-words text-(--theme-danger)">
                        {task.error}
                      </p>
                    )}
                    {task.steps?.map((step, index) => (
                      <p key={`${step.at}-${index}`} className="break-words">
                        {timestamp(step.at)} · {step.progress}% · {step.message}
                      </p>
                    ))}
                    {task.lines.length > 0 && (
                      <pre className="m-0 max-h-56 overflow-auto whitespace-pre-wrap break-words text-xs">
                        {task.lines.join('\n')}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </Modal>
    </>
  )
}
