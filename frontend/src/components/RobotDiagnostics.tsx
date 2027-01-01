import { RobotMaintenance } from './RobotMaintenance'
import { RuntimeChecks } from './RuntimeChecks'
import { RuntimeComparison } from './RuntimeComparison'
import { RefreshButton } from './RefreshButton'
import { useState, Fragment, useEffect, useId } from 'react'
import { Activity, X } from './icons'
import { Tabs } from './Tabs'
import {
  useRobotDiagnosticLogsQuery,
  useRobotDiagnosticTaskQuery,
  useSetRobotMonitoringMutation,
  useLiveDiagnosticsQuery,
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
  const prefix = useId()
  const [tab, setTab] = useState<
    'maintenance' | 'checks' | 'compare' | 'plugins' | 'messages' | 'overview' | 'monitor' | 'logs' | 'history'
  >('overview')
  const [open, setOpen] = useState(false)
  const [taskId, setTaskId] = useState('')
  const [logSource, setLogSource] = useState<'all' | 'err'>('all')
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
    isError: taskError,
    refetch: refreshTask
  } = useRobotDiagnosticTaskQuery(
    { root, taskId },
    { skip: !open || tab !== 'history' || !taskId }
  )

  const {
    currentData: logs,
    isFetching: loadingLogs,
    error: logError,
    refetch: refreshLogs
  } = useRobotDiagnosticLogsQuery(
    { root, source: logSource },
    { skip: !open || tab !== 'logs', refetchOnMountOrArgChange: true }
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
      root,
      observedAt: report.observedAt,
      pm2: report.pm2,
      platform: report.platformConnection.state,
      ports: report.ports.map(port => ({
        port: port.port,
        tcp: port.tcp.state
      })),
      findings: report.findings.map(item => item.code),
      incidents: monitoring?.incidents.map(({ id, occurrences, lastSeen }) => ({
        id,
        occurrences,
        lastSeen
      }))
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
    setLogSource('all')
    setTab('overview')
    setOpen(false)
  }

  const issues = [
    ...new Set([
      ...(report?.findings.map(item => item.message) ?? []),
      ...(report?.preflight?.missing ?? [])
    ])
  ]
  const live = tab === 'plugins' || tab === 'messages'
  const {
    currentData: snapshot,
    isFetching: checking,
    error: liveError,
    refetch: refreshLive
  } = useLiveDiagnosticsQuery(
    { root, view: tab === 'messages' ? 'messages' : 'plugins' },
    { skip: !open || !live, refetchOnMountOrArgChange: true }
  )
  const panels = [
    { id: 'overview', label: '概览' },
    { id: 'plugins', label: '插件健康' },
    { id: 'messages', label: '消息追踪' },
    { id: 'compare', label: '运行对比' },
    { id: 'checks', label: '专项自检' },
    { id: 'maintenance', label: '资源与备份' },
    {
      id: 'monitor',
      label: '监控',
      meta: monitoring?.incidents.length || undefined
    },
    { id: 'logs', label: 'PM2 日志' },
    { id: 'history', label: '操作记录' }
  ] as const
  return (
    <>
      <Button disabled={!root} onClick={() => setOpen(true)}>
        生产诊断
      </Button>
      <Modal
        open={open}
        onClose={close}
        onBackdropClick={close}
        ariaLabel="生产诊断"
      >
        <section className="modal-surface modal-surface-flush flex h-[min(540px,88dvh)] w-full max-w-3xl flex-col overflow-hidden">
          <header className="flex items-center gap-2">
            <Activity className="size-5 shrink-0 text-(--theme-text-muted)" />
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-base font-semibold">生产诊断</h2>
              <p
                className="truncate text-xs text-(--theme-text-muted)"
                title={root}
              >
                {report?.project?.name || root} {report?.project?.version}
              </p>
            </div>
            {tab !== 'compare' && tab !== 'checks' && tab !== 'maintenance' && (
              <RefreshButton
                label="刷新诊断"
                busy={isFetching || loadingLogs || loadingTask}
                onClick={() => {
                  void refetch()
                  if (live) void refreshLive()
                  if (tab === 'logs') void refreshLogs()
                  if (tab === 'history' && taskId) void refreshTask()
                }}
              />
            )}
            <Button variant="icon" aria-label="关闭" onClick={close}>
              <X className="size-4" />
            </Button>
          </header>
          <Tabs
            items={panels}
            idPrefix={prefix}
            value={tab}
            onChange={value => setTab(value)}
            ariaLabel="诊断内容"
            className="mx-4 mt-2 shrink-0 overflow-x-auto whitespace-nowrap"
          />
          <div
            key={tab}
            role="tabpanel"
            tabIndex={0}
            aria-labelledby={prefix + '-tab-' + tab}
            id={prefix + '-panel-' + tab}
            className="min-h-0 flex-1 overflow-auto p-4 text-sm"
          >
            {isFetching && !report && <p role="status">正在检查运行状态…</p>}
            {isError && (
              <p role="alert">
                无法刷新诊断。{report ? '以下为上次采集结果。' : '请重试。'}
              </p>
            )}
            {tab === 'maintenance' && open && <RobotMaintenance root={root} />}
            {tab === 'checks' && open && <RuntimeChecks root={root} />}
            {tab === 'compare' && open && <RuntimeComparison root={root} />}
            {live && (
              <div className="grid gap-3">
                {checking && <p role="status">正在检查…</p>}
                {liveError ? (
                  <p role="alert">
                    {(liveError as { data?: { error?: string } }).data?.error ||
                      '无法读取运行实例'}
                  </p>
                ) : null}
                {tab === 'plugins' && snapshot?.plugins?.length === 0 && (
                  <p>未找到插件</p>
                )}
                {tab === 'plugins' &&
                  snapshot?.plugins?.map(p => (
                    <section
                      className="grid gap-1 rounded-lg border p-3 text-sm break-all"
                      key={p.name}
                    >
                      <strong>
                        {p.name} {p.version} ·{' '}
                        {p.ready
                          ? '已就绪'
                          : p.status === 'failed'
                            ? '加载失败'
                            : p.status === 'unknown'
                              ? '未验证'
                              : '未就绪'}
                      </strong>
                      <span>
                        {p.installed ? '已安装' : '未检出'} ·{' '}
                        {p.enabled ? '已启用' : '未启用'} ·{' '}
                        {p.configComplete === undefined
                          ? ''
                          : p.configComplete
                            ? '配置完整 · '
                            : '配置待检查 · '}
                        {p.commands} 条指令
                      </span>
                      {p.advice && <p>{p.advice}</p>}
                    </section>
                  ))}
                {tab === 'messages' && snapshot?.messages?.length === 0 && (
                  <p>暂无近期记录，请检查平台连接后重新发送</p>
                )}
                {tab === 'messages' &&
                  snapshot?.messages?.map(m => (
                    <details
                      key={m.id}
                      className="rounded-lg border p-3 text-sm break-all"
                    >
                      <summary className="cursor-pointer">
                        {new Date(m.time).toLocaleTimeString()} · {m.result}
                      </summary>
                      <p>{m.advice}</p>
                      <ol>
                        {m.steps.map((s, i) => (
                          <li key={i}>
                            {s.ms} ms · {s.plugin} {s.label}
                          </li>
                        ))}
                      </ol>
                      {m.truncated && <p>仅显示部分步骤</p>}
                      <code>{m.id}</code>
                    </details>
                  ))}
              </div>
            )}
            {report && (
              <>
                {tab === 'overview' && (
                  <div className="grid gap-4">
                    <section
                      className={
                        issues.length
                          ? 'rounded-lg bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300'
                          : 'rounded-lg bg-emerald-500/10 p-3 text-emerald-800 dark:text-emerald-300'
                      }
                    >
                      <strong>
                        {issues.length
                          ? '有 ' + issues.length + ' 项需要关注'
                          : '本次检查未发现异常'}
                      </strong>
                      {issues.length > 0 && (
                        <ul className="mt-1 list-disc pl-5">
                          {issues.map(item => (
                            <li key={item} className="break-words">
                              {item}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[
                        [
                          '工作台本机运行',
                          report.localRuntime
                            ? taskStatus[report.localRuntime.status] ||
                              report.localRuntime.status
                            : '暂无运行记录'
                        ],
                        ['PM2', pm2Status[report.pm2.state]],
                        [
                          '平台连接',
                          platformLabels[report.platformConnection?.state] ||
                            '未知'
                        ]
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="rounded-lg bg-(--theme-surface-raised) p-3"
                        >
                          <dt className="text-xs text-(--theme-text-muted)">
                            {label}
                          </dt>
                          <dd className="m-0 mt-1 font-semibold">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {report.pm2.processes.length > 0 && (
                      <strong>PM2 进程</strong>
                    )}
                    {report.pm2.processes.map(process => (
                      <p key={process.id}>
                        {process.name} ·{' '}
                        {taskStatus[process.status] || process.status}
                        {process.pid > 0 && ` · PID ${process.pid}`}
                        {' · '}重启 {process.restarts} 次
                      </p>
                    ))}
                    <strong>端口与服务</strong>
                    {!report.ports.length && (
                      <p className="text-(--theme-text-muted)">
                        暂无可检测的端口。
                      </p>
                    )}
                    {report.ports.map(port => (
                      <div
                        key={port.kind}
                        className="grid gap-1 rounded-md border border-(--theme-border-default) p-2"
                      >
                        <p>
                          {port.label}
                          {port.configuredPort &&
                            ` · 配置 ${port.configuredPort}`}
                          {port.actualPort
                            ? ` · 实际 ${port.actualPort}`
                            : ` · 检测 ${port.port}`}
                        </p>
                        <p>
                          TCP {tcpLabels[port.tcp?.state] || '未知'} · 归属{' '}
                          {ownerLabels[port.ownership?.state] || '未知'} ·
                          应用就绪{' '}
                          {readinessLabels[port.applicationReadiness?.state] ||
                            '未知'}
                          {port.httpStatus && ` · HTTP ${port.httpStatus}`}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                {tab === 'monitor' && (
                  <section className="grid gap-3" aria-label="运行监控">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-sm font-semibold">运行监控</h3>
                      <div className="flex flex-wrap gap-2">
                        {monitoring && !monitoring.unavailable && (
                          <Button
                            disabled={
                              monitoringChange.isLoading ||
                              isFetching ||
                              isError
                            }
                            onClick={() =>
                              void setMonitoring({
                                root,
                                enabled: !monitoring.enabled
                              })
                            }
                          >
                            {monitoringChange.isLoading
                              ? '保存中…'
                              : monitoring.enabled
                                ? '关闭监控'
                                : '启用监控'}
                          </Button>
                        )}
                      </div>
                    </div>

                    {monitoringChange.isError && (
                      <p role="alert">保存监控设置失败，请重试。</p>
                    )}
                    {!monitoring || monitoring.unavailable ? (
                      <p role="alert">监控记录暂不可用，请刷新重试。</p>
                    ) : (
                      <>
                        <p className="text-(--theme-text-muted)">
                          {monitoring.running
                            ? '正在采集 PM2 异常'
                            : monitoring.enabled
                              ? '已启用，采集器尚未运行'
                              : '已关闭，保留历史记录'}
                          {monitoring.webhook
                            ? ' · 已配置 Webhook 通知'
                            : ' · 仅在工作台记录'}
                        </p>
                        <p className="text-xs">
                          仅记录异常并通知
                        </p>
                        {monitoring.total > 0 ? (
                          <>
                            <h4 className="m-0 text-sm">
                              近期异常（共 {monitoring.total} 条）
                            </h4>
                            {monitoring.incidents.map(item => (
                              <details
                                key={item.id}
                                className="min-w-0 rounded-lg bg-(--theme-surface-raised) p-3 break-all"
                              >
                                <summary className="cursor-pointer">
                                  {item.process} · {item.occurrences} 次 ·{' '}
                                  {timestamp(item.lastSeen)}
                                </summary>
                                <p className="whitespace-pre-wrap">
                                  {item.sample}
                                </p>
                                <p className="text-xs">
                                  首次记录 {timestamp(item.firstSeen)} ·{' '}
                                  {item.id}
                                </p>
                              </details>
                            ))}
                          </>
                        ) : (
                          <p>暂无异常记录。</p>
                        )}
                      </>
                    )}
                  </section>
                )}
                {tab === 'logs' && (
                  <div className="grid gap-2 rounded-md border border-(--theme-border-default) p-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant={logSource === 'all' ? 'primary' : 'secondary'}
                        aria-pressed={logSource === 'all'}
                        onClick={() => setLogSource('all')}
                      >
                        全部
                      </Button>
                      <Button
                        variant={logSource === 'err' ? 'primary' : 'secondary'}
                        aria-pressed={logSource === 'err'}
                        onClick={() => setLogSource('err')}
                      >
                        仅 stderr
                      </Button>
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
                          <pre className="m-0 overflow-auto rounded-lg bg-slate-950 p-3 whitespace-pre-wrap break-words text-xs leading-5 text-slate-100">
                            {logs.lines
                              .map(line => `[${line.source}] ${line.text}`)
                              .join('\n')}
                          </pre>
                        )}
                      </>
                    )}
                  </div>
                )}
                {tab === 'history' && (
                  <div className="grid gap-2">
                    {report.recentOperations.length === 0 && (
                      <p>暂无操作记录。</p>
                    )}
                    {report.recentOperations.map(operation => (
                      <Fragment key={operation.id}>
                        <Button variant="secondary" size="inherit"
                          type="button"
                          aria-expanded={taskId === operation.id}
                          className="justify-start whitespace-normal text-left"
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
                        </Button>
                        {taskId === operation.id && (
                          <>
                            {loadingTask && (
                              <p role="status">正在读取操作详情…</p>
                            )}
                            {taskError && (
                              <p role="alert">无法读取这条操作记录。</p>
                            )}
                            {task && (
                              <div className="grid gap-2 rounded-md border border-(--theme-border-default) p-3">
                                <p className="break-all font-mono text-xs">
                                  {task.id}
                                </p>
                                {task.account && <p>发起账户 {task.account}</p>}
                                {task.root && (
                                  <p className="break-all">
                                    目标机器人 {task.root}
                                  </p>
                                )}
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
                                  <p
                                    key={`${step.at}-${index}`}
                                    className="break-words"
                                  >
                                    {timestamp(step.at)} · {step.progress}% ·{' '}
                                    {step.message}
                                  </p>
                                ))}
                                {task.lines.length > 0 && (
                                  <pre className="m-0 overflow-auto rounded-lg bg-slate-950 p-3 whitespace-pre-wrap break-words text-xs leading-5 text-slate-100">
                                    {task.lines.join('\n')}
                                  </pre>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </Fragment>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <footer className="flex items-center justify-between gap-2">
            <span role="status" className="text-xs text-(--theme-text-muted)">
              {copyResult ||
                (report && '采集于 ' + timestamp(report.observedAt))}
            </span>
            <Button
              size="sm"
              disabled={!report}
              onClick={() => void copySummary()}
            >
              复制诊断摘要
            </Button>
          </footer>
        </section>
      </Modal>
    </>
  )
}
