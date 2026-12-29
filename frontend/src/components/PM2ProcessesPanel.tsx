import { Button } from './Button'
import { useState } from 'react'
import { RefreshButton } from './RefreshButton'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import {
  Activity,
  ClipboardList,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
  X
} from './icons'
import { ConfirmDialog } from './ConfirmDialog'
import { DesktopWindow } from './DesktopWindow'
import { useRobotPM2ProcessesQuery } from '../store/workspaceApi'

export function PM2ProcessesPanel({
  open,
  root,
  minimized,
  onClose,
  onMinimize,
  onOpenLogs,
  onRun,
  zIndex,
  onActivate,
  native = false,
  actionError
}: {
  native?: boolean
  actionError?: string
  open: boolean
  root: string
  minimized: boolean
  onClose: () => void
  onMinimize: () => void
  onOpenLogs: () => void
  onRun: (action: string, message?: string) => Promise<boolean>
  zIndex: number
  onActivate: () => void
}) {
  const { data, isFetching, isError, error, refetch } =
    useRobotPM2ProcessesQuery(root, {
      skip: !open || !root
    })
  const items = data?.items ?? []
  const [pendingAction, setPendingAction] = useState<{
    action: string
    label: string
    note: string
    process: { id: number; name: string }
  } | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  if (!open) return null
  const formatBytes = (value: number) => {
    if (!value) return '—'
    const units = ['B', 'KB', 'MB', 'GB']
    let size = value
    let index = 0
    while (size >= 1024 && index < units.length - 1) {
      size /= 1024
      index++
    }
    return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`
  }
  const formatUptime = (value: number) => {
    if (!value) return '—'
    const seconds = Math.floor((Date.now() - value) / 1000)
    if (seconds < 60) return `${seconds}s`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`
    return `${Math.floor(seconds / 86400)}d`
  }
  const statusTone = (status: string) =>
    status === 'online'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
      : status === 'launching'
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
  const requestAction = (
    action: string,
    label: string,
    note: string,
    process: { id: number; name: string }
  ) => setPendingAction({ action, label, note, process })
  const confirmAction = async () => {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    try {
      if (await onRun(pendingAction.action, String(pendingAction.process.id)))
        await refetch()
    } finally {
      setActionBusy(false)
      setPendingAction(null)
    }
  }
  return (
    <DesktopWindow
      native={native}
      id="pm2Status"
      open
      minimized={minimized}
      title="PM2 进程"
      subtitle="当前机器人的 PM2 守护进程管理的全部服务"
      icon={
        <Activity className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
      }
      onClose={onClose}
      onMinimize={onMinimize}
      zIndex={zIndex}
      onActivate={onActivate}
      initialPosition={{ left: 216, top: 200 }}
      actions={
        <Button variant="icon" size="inherit"
          className="size-8 p-0"
          disabled={isFetching}
          onClick={() => void refetch()}
          aria-label="刷新 PM2 进程"
          title="刷新"
        >
          <RefreshCw className="size-4" />
        </Button>
      }
    >
      <section className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
        <div>
          {actionError && (
            <p className="px-3 py-2 text-sm text-red-600" role="alert">
              {actionError}
            </p>
          )}
        </div>
        <header className="hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Terminal className="size-4 shrink-0 text-brand-600 dark:text-brand-200" />
            <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              PM2 进程
            </strong>
            <small className="hidden text-xs text-slate-400 sm:inline">
              当前机器人的 PM2 守护进程管理的全部服务
            </small>
          </div>
          <div className="flex items-center gap-1">
            <button
              className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              disabled={isFetching}
              onClick={() => void refetch()}
              aria-label="刷新 PM2 进程"
              title="刷新"
            >
              <RefreshCw className="size-4" />
            </button>
            <button
              className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              onClick={onClose}
              aria-label="关闭 PM2 进程"
              title="关闭"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>
        {isError ? (
          <div className="grid min-h-0 place-items-center gap-3 p-8 text-center">
            <p className="text-xs text-slate-500">
              {operationErrorMessage(error, '无法读取 PM2 进程。')}
            </p>
            <RefreshButton label="重试" onClick={() => void refetch()} />
          </div>
        ) : isFetching && !items.length ? (
          <div className="grid min-h-0 place-items-center p-8 text-xs text-slate-400">
            正在读取 PM2 进程…
          </div>
        ) : !items.length ? (
          <div className="grid min-h-0 place-items-center p-8 text-xs text-slate-400">
            当前没有正在运行的 PM2 进程。
          </div>
        ) : (
          <div className="min-h-0 overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-400 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-medium">ID</th>
                  <th className="px-3 py-2 font-medium">名称</th>
                  <th className="px-3 py-2 font-medium">状态</th>
                  <th className="px-3 py-2 font-medium">PID</th>
                  <th className="px-3 py-2 font-medium">内存</th>
                  <th className="px-3 py-2 font-medium">CPU</th>
                  <th className="px-3 py-2 font-medium">重启</th>
                  <th className="px-3 py-2 font-medium">运行时长</th>
                  <th className="px-3 py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map(item => (
                  <tr
                    key={item.id}
                    className="text-slate-700 dark:text-slate-200"
                  >
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {item.id}
                    </td>
                    <td className="px-3 py-2 font-semibold">{item.name}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusTone(item.status)}`}
                      >
                        <i className="inline-block size-1.5 rounded-full bg-current" />
                        {item.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono">{item.pid || '—'}</td>
                    <td className="px-3 py-2 font-mono">
                      {formatBytes(item.memory)}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {item.cpu ? `${item.cpu.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono">{item.restarts}</td>
                    <td className="px-3 py-2 font-mono">
                      {formatUptime(item.uptime)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <Button variant="secondary" size="inherit"
                          className="gap-1.5"
                          disabled={actionBusy}
                          onClick={() =>
                            requestAction(
                              'pm2-process-start',
                              `启动 ${item.name}`,
                              `会启动 PM2 进程 #${item.id}。`,
                              item
                            )
                          }
                          aria-label={`启动 ${item.name}`}
                          title="启动"
                        >
                          <Play className="size-3.5" />
                          <span>启动</span>
                        </Button>
                        <Button variant="secondary" size="inherit"
                          className="gap-1.5"
                          disabled={actionBusy}
                          onClick={() =>
                            requestAction(
                              'pm2-process-restart',
                              `重启 ${item.name}`,
                              `会重启 PM2 进程 #${item.id}。`,
                              item
                            )
                          }
                          aria-label={`重启 ${item.name}`}
                          title="重启"
                        >
                          <RefreshCw className="size-3.5" />
                          <span>重启</span>
                        </Button>
                        <Button variant="secondary" size="inherit"
                          className="gap-1.5"
                          disabled={actionBusy}
                          onClick={() =>
                            requestAction(
                              'pm2-process-reload',
                              `重载 ${item.name}`,
                              `会尽量不中断地重载 PM2 进程 #${item.id}。`,
                              item
                            )
                          }
                          aria-label={`重载 ${item.name}`}
                          title="重载"
                        >
                          <RefreshCw className="size-3.5" />
                          <span>重载</span>
                        </Button>
                        <Button variant="secondary" size="inherit"
                          className="gap-1.5"
                          disabled={actionBusy}
                          onClick={() =>
                            requestAction(
                              'pm2-process-stop',
                              `停止 ${item.name}`,
                              `会停止 PM2 进程 #${item.id}。`,
                              item
                            )
                          }
                          aria-label={`停止 ${item.name}`}
                          title="停止"
                        >
                          <X className="size-3.5" />
                          <span>停止</span>
                        </Button>
                        <Button variant="secondary" size="inherit"
                          className="gap-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-300 dark:hover:bg-rose-950"
                          disabled={actionBusy}
                          onClick={() =>
                            requestAction(
                              'pm2-process-delete',
                              `删除 ${item.name}`,
                              `会从 PM2 中删除进程 #${item.id}；之后可按需要重新启动。`,
                              item
                            )
                          }
                          aria-label={`删除 ${item.name}`}
                          title="删除"
                        >
                          <Trash2 className="size-3.5" />
                          <span>删除</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-700">
          <span className="text-xs text-slate-500">
            共 {items.length} 个进程
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" size="inherit"
              className="gap-1.5"
              disabled={actionBusy}
              onClick={onOpenLogs}
              title="查看 PM2 日志"
            >
              <ClipboardList className="size-4" />
              日志
            </Button>
            <RefreshButton
              label="刷新"
              disabled={isFetching || actionBusy}
              onClick={() => void refetch()}
              busy={isFetching}
            />
          </div>
        </footer>
      </section>
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.label ?? ''}
        message={pendingAction?.note ?? ''}
        confirmLabel={'确认'}
        cancelLabel="取消"
        destructive={pendingAction?.action === 'pm2-process-delete'}
        busy={actionBusy}
        onCancel={() => !actionBusy && setPendingAction(null)}
        onConfirm={() => void confirmAction()}
      />
    </DesktopWindow>
  )
}
