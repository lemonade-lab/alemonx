import { createTaskRefresh, queryClient } from '../store/queryClient'
import { robotTaskEndpoint } from '../store/api/runtime'
import { Button } from './Button'
import { useEffect, useRef, useState } from 'react'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import cn from 'classnames'
import {
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Play
} from './icons'
import { useIsPhoneViewport } from '../hooks/useIsPadViewport'
import { SidebarWindowSectionNav } from './SidebarWindow'
import {
  useRobotTasksQuery,
  useRobotTaskQuery,
  useControlRobotTaskMutation
} from '../store/workspaceApi'
import { formatTaskTime } from './dashboardProjectUtils'

export function OperationTasksPage({
  root,
  initialTaskId = '',
  sidebarLayout = false
}: {
  root: string
  initialTaskId?: string
  sidebarLayout?: boolean
}) {
  const { data, isFetching } = useRobotTasksQuery(undefined, {
    // Recover missed task events after a proxy or container reconnect.
    pollingInterval: 10000,
    refetchOnMountOrArgChange: true
  })
  const [controlTask, { isLoading: controlling }] =
    useControlRobotTaskMutation()
  const [controlError, setControlError] = useState('')
  const [cancelling, setCancelling] = useState('')
  const act = async (id: string, action: 'cancel' | 'retry') => {
    setControlError('')
    try {
      const result = await controlTask({ id, action }).unwrap()
      if (action === 'cancel') setCancelling(id)
      else if (result.id) setSelected(result.id)
    } catch (reason) {
      setControlError(operationErrorMessage(reason, '任务操作失败，请重试。'))
    }
  }
  const tasks = [...(Array.isArray(data) ? data : [])].sort(
    (a, b) => Number(b.status === 'running') - Number(a.status === 'running')
  )
  const phone = useIsPhoneViewport()
  const [selected, setSelected] = useState(initialTaskId)
  const firstTask = tasks[0]?.id
  useEffect(() => {
    if (!selected && firstTask) setSelected(firstTask)
  }, [firstTask, selected, setSelected])
  const currentId = selected || firstTask || ''
  const activeTaskButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    activeTaskButton.current?.scrollIntoView({ block: 'nearest' })
  }, [currentId, phone, sidebarLayout, tasks.length])
  const listedTask = tasks.find(item => item.id === currentId)
  const { currentData: detail, isError: detailError } = useRobotTaskQuery(
    currentId,
    {
      skip: !currentId,
      // Keep the selected log moving while SSE reconnects or replays.
      pollingInterval: task =>
        (task ?? listedTask)?.status === 'running' ? 400 : 0,
      refetchOnMountOrArgChange: true
    }
  )
  const current = detail ?? listedTask
  const running = current?.status === 'running'
  useEffect(() => {
    if (!running || !currentId) return
    // Read an authoritative snapshot once per burst, even after SSE replay.
    const refresh = createTaskRefresh(() =>
      queryClient.refetchQueries(
        {
          queryKey: robotTaskEndpoint.key(currentId),
          exact: true,
          type: 'active'
        },
        { cancelRefetch: false }
      )
    )
    const onOutput = (event: Event) => {
      const { topic, type, data } = (event as CustomEvent).detail
      if (topic === 'robot' && type === 'output' && data?.taskId === currentId)
        refresh.schedule()
    }
    window.addEventListener('alx:unified-event', onOutput)
    return () => {
      window.removeEventListener('alx:unified-event', onOutput)
      refresh.dispose()
    }
  }, [currentId, running])
  const taskStateLabel = {
    running: '进行中',
    completed: '已完成',
    failed: '需要处理',
    cancelled: '已取消',
    interrupted: '执行结果未知'
  }
  const label = (action: string) =>
    action.startsWith('setup:')
      ? `系统插件 · ${action.split(':').slice(-1)[0]}`
      : action.startsWith('prepare-script:')
        ? '脚本依赖 · ' + action.slice(15)
        : ({
            'prepare-app': '前台启动 · 安装依赖',
            'prepare-app-open': '应用启动 · 安装依赖',
            'prepare-dev': '开发启动 · 安装依赖',
            'prepare-plugin': '插件开发 · 安装依赖',
            'runtime-switch': '切换运行时',
            'runtime-repair': '修复运行环境',
            'pm2-register': '注册后台进程',
            'remove-local-package': '移除本地插件',
            'git-clone-package': '克隆插件仓库',
            'install': '安装依赖',
            'upgrade-alemon': '升级 AlemonJS 依赖',
            'dependency-status': '检查依赖',
            'dev': '开发启动',
            'dev-stop': '停止开发模式',
            'app': '前台运行',
            'app-stop': '停止前台运行',
            'pm2': '后台启动',
            'pm2-stop': '停止 PM2',
            'pm2-restart': '重启 PM2',
            'pm2-reload': '重载 PM2',
            'pm2-delete': '删除 PM2 进程',
            'pm2-status': '查看 PM2 状态',
            'pm2-logs': '查看 PM2 日志',
            'install-package': '安装插件',
            'uninstall-package': '卸载插件',
            'install-connection': 'Yarn 安装连接包',
            'uninstall-connection': 'Yarn 卸载连接包',
            'git-release': 'GIT 发布',
            'npm-publish': 'NPM 发布'
          }[action] ?? action)
  return (
    <section className="workspace-content system-feature-page mx-auto max-w-215">
      {!sidebarLayout && (
        <header className="system-feature-header">
          <span className="system-feature-header-icon bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
            <ClipboardList className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
              任务
            </strong>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">
              全部机器人与系统操作
            </span>
          </div>
        </header>
      )}
      {sidebarLayout && phone && (
        <SidebarWindowSectionNav>
          <div className="grid grid-cols-1 gap-1" aria-label="任务列表">
            {tasks.map(item => {
              const Icon =
                {
                  running: Play,
                  completed: CheckCircle2,
                  failed: AlertTriangle,
                  interrupted: AlertTriangle,
                  cancelled: XCircle
                }[item.status] ?? ClipboardList
              const name = label(item.action)
              const time = formatTaskTime(item.createdAt)
              const shortName = item.action.startsWith('prepare-')
                ? '安装依赖'
                : name.split(' · ')[0]
              const description = [
                name,
                item.root?.split(/[\\/]/).pop(),
                taskStateLabel[item.status],
                time
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <button
                  key={item.id}
                  type="button"
                  ref={currentId === item.id ? activeTaskButton : undefined}
                  title={description}
                  aria-label={description}
                  aria-current={currentId === item.id ? 'page' : undefined}
                  onClick={() => setSelected(item.id)}
                >
                  <span className="flex items-center gap-0.5 tabular-nums">
                    <Icon aria-hidden="true" className="size-3.5" />
                    {time.slice(-5)}
                  </span>
                  <span className="max-w-full truncate text-[10px]">
                    {shortName}
                  </span>
                </button>
              )
            })}
          </div>
        </SidebarWindowSectionNav>
      )}
      {sidebarLayout && !phone && tasks.length > 0 && (
        <SidebarWindowSectionNav>
          <div className="sidebar-window-log-list" aria-label="任务列表">
            {tasks.map(item => (
              <button
                key={item.id}
                className="sidebar-window-log-item"
                type="button"
                aria-current={current?.id === item.id ? 'page' : undefined}
                onClick={() => setSelected(item.id)}
              >
                <i
                  className={cn(
                    'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] not-italic',
                    item.status === 'completed' &&
                      'system-feature-status-success',
                    item.status === 'failed' && 'system-feature-status-danger',
                    item.status === 'running' && 'system-feature-status-running'
                  )}
                >
                  {item.status === 'running'
                    ? '◌'
                    : item.status === 'completed'
                      ? '✓'
                      : '!'}
                </i>
                <span className="min-w-0">
                  <strong>{label(item.action)}</strong>
                  <small>
                    {item.root &&
                      item.root !== root &&
                      item.root.split(/[\\/]/).pop() + ' · '}
                    {taskStateLabel[item.status]}
                    {item.createdAt && ` · ${formatTaskTime(item.createdAt)}`}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </SidebarWindowSectionNav>
      )}
      {!currentId && isFetching ? (
        <p className="m-0 text-xs text-slate-500">正在读取任务…</p>
      ) : !currentId ? (
        <p className="m-0 text-xs text-slate-500">暂无任务。</p>
      ) : (
        <div className="grid gap-3">
          {!sidebarLayout && (
            <div className="task-list grid gap-1">
              {tasks.map(item => (
                <button
                  key={item.id}
                  className={cn(
                    'system-feature-row flex items-center gap-2 text-left text-xs transition',
                    current?.id === item.id && 'system-feature-row-active'
                  )}
                  onClick={() => setSelected(item.id)}
                >
                  <i
                    className={cn(
                      'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] not-italic',
                      item.status === 'completed' &&
                        'system-feature-status-success',
                      item.status === 'failed' &&
                        'system-feature-status-danger',
                      item.status === 'running' &&
                        'system-feature-status-running'
                    )}
                  >
                    {item.status === 'running'
                      ? '◌'
                      : item.status === 'completed'
                        ? '✓'
                        : '!'}
                  </i>
                  <span className="grid gap-0.5 text-slate-700 dark:text-slate-200">
                    {label(item.action)}
                    <small className="text-[11px] text-slate-400">
                      {item.root &&
                        item.root !== root &&
                        item.root.split(/[\\/]/).pop() + ' · '}
                      {taskStateLabel[item.status]}
                    </small>
                  </span>
                  {item.createdAt && (
                    <time
                      className="ml-auto shrink-0 text-[11px] tabular-nums text-slate-400 dark:text-slate-500"
                      dateTime={item.createdAt}
                    >
                      {formatTaskTime(item.createdAt)}
                    </time>
                  )}
                </button>
              ))}
            </div>
          )}
          {!current && (
            <p className="m-0 text-xs text-slate-500" role="status">
              {detailError
                ? '无法读取该任务，任务可能已过期。'
                : '正在读取任务…'}
            </p>
          )}
          {current && (
            <div className="grid gap-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                {sidebarLayout && (
                  <div className="grid min-w-0 gap-0.5 px-0.5">
                    <strong className="text-sm font-semibold text-(--theme-text-strong)">
                      {label(current.action)}
                    </strong>
                    <small className="text-xs text-(--theme-text-muted)">
                      {current.status === 'failed'
                        ? '执行失败'
                        : taskStateLabel[current.status]}
                      {current.createdAt &&
                        ` · ${formatTaskTime(current.createdAt)}`}
                    </small>
                  </div>
                )}
                <div className="ml-auto shrink-0">
                  {current.status === 'running' ? (
                    <Button
                      variant="secondary"
                      size="inherit"

                      disabled={
                        controlling ||
                        cancelling === current.id ||
                        !current.canCancel
                      }
                      onClick={() => void act(current.id, 'cancel')}
                    >
                      {cancelling === current.id ? '正在取消…' : '取消任务'}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="inherit"

                      disabled={controlling || !current.canRetry}
                      onClick={() => void act(current.id, 'retry')}
                    >
                      重新执行
                    </Button>
                  )}
                </div>
              </div>
              {!(current.status === 'running'
                ? current.canCancel
                : current.canRetry) && (
                <small className="px-0.5 text-xs text-slate-500">
                  请在原页面操作
                </small>
              )}
              {current.root && !current.account && (
                <small className="break-all text-xs text-(--theme-text-muted)">
                  {current.root}
                </small>
              )}
              {current.account && (
                <p className="break-all text-xs text-(--theme-text-muted)">
                  MCP 发起账户 {current.account} · 目标机器人 {current.root}
                </p>
              )}
              {controlError && (
                <p role="alert" className="text-xs text-red-600">
                  {controlError}
                </p>
              )}
              <pre
                tabIndex={0}
                aria-label="任务输出"
                role="region"
                className="max-md:whitespace-pre-wrap max-md:break-all max-md:min-h-64 max-md:text-xs overflow-auto rounded-lg bg-slate-950 p-2 text-[11px] leading-5 text-slate-200"
              >
                {[
                  current.error,
                  current.output === current.error ? '' : current.output
                ]
                  .filter(Boolean)
                  .join('\n\n') ||
                  (current.status === 'running'
                    ? '正在等待任务输出…'
                    : '本次任务没有输出。')}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
