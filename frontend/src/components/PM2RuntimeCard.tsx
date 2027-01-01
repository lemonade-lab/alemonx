import { TextInput } from './ui/fields'
import { useState, useCallback, useEffect, useRef } from 'react'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import cn from 'classnames'
import {
  ClipboardList,
  Play,
  RefreshCw,
  Settings,
  Trash2,
  X,
  type WorkbenchIcon
} from './icons'
import { Button } from './Button'
import { SourceTextarea } from './SourceTextarea'
import { ConfirmDialog } from './ConfirmDialog'
import { Modal } from './Modal'
import { type PM2Process } from '../store/workspaceApi'
import { StatusDot } from './ProjectIndicators'
import { type PM2RegistrationSettings } from './dashboardProjectUtils'

export function PM2RuntimeCard({
  foregroundRunning,
  onRunningChange,
  root,
  onOpenLogs,
  onProcessAction
}: {
  root: string
  foregroundRunning: boolean
  onRunningChange: (running: boolean) => void
  onOpenLogs: () => void
  onProcessAction: (action: string, processID: number) => Promise<boolean>
}) {
  const [items, setItems] = useState<PM2Process[]>([])
  const [transferError, setTransferError] = useState('')
  const [streamError, setStreamError] = useState('')
  const [settings, setSettings] = useState<PM2RegistrationSettings | null>(
    null
  )
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [overwriteAction, setOverwriteAction] = useState<
    'save' | 'apply' | null
  >(null)
  const [needsApply, setNeedsApply] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [pendingAction, setPendingAction] = useState<{
    action: string
    label: string
    confirmLabel: string
    note: string
    process: PM2Process
  } | null>(null)
  const [envText, setEnvText] = useState('')

  const snapshotRevision = useRef(0)
  const updateProcesses = useCallback((processes: PM2Process[]) => {
    snapshotRevision.current++
    setItems(processes)
    onRunningChange(processes.some(item =>
      ['online', 'launching', 'waiting restart', 'stopping'].includes(item.status)
    ))
  }, [onRunningChange])

  const refreshProcesses = useCallback(async () => {
    if (!root) return
    const revision = ++snapshotRevision.current
    try {
      const response = await fetch(
        `/api/v1/robot/pm2-processes?${new URLSearchParams({ root, scope: 'project' })}`
      )
      const result = (await response.json()) as {
        items?: PM2Process[]
        error?: string
      }
      if (revision !== snapshotRevision.current) return
      if (!response.ok)
        throw new Error(result.error || '无法读取 PM2 进程状态。')
      updateProcesses(result.items ?? [])
      setStreamError('')
    } catch (reason) {
      if (revision !== snapshotRevision.current) return
      setStreamError(operationErrorMessage(reason, '无法读取 PM2 进程状态。'))
    }
  }, [root, updateProcesses, setStreamError])

  const loadSettings = useCallback(async () => {
    if (!root) return
    try {
      const response = await fetch(
        `/api/v1/robot/pm2-registration?${new URLSearchParams({ root })}`
      )
      const result = (await response.json()) as PM2RegistrationSettings & {
        error?: string
      }
      if (!response.ok)
        throw new Error(result.error || '无法读取后台运行配置。')
      setSettings(result)
      setEnvText(
        Object.entries(result.env ?? {})
          .map(([key, value]) => `${key}=${value}`)
          .join('\n')
      )
      setStreamError('')
    } catch (reason) {
      setStreamError(operationErrorMessage(reason, '无法读取后台运行配置。'))
    }
  }, [root, setEnvText, setSettings, setStreamError])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  useEffect(() => {
    if (!root) return
    setItems([])
    setStreamError('')
    void refreshProcesses()
    const stream = new EventSource(
      `/api/v1/robot/pm2-processes/stream?${new URLSearchParams({ root })}`
    )
    stream.onmessage = event => {
      try {
        const payload = JSON.parse(event.data) as {
          items?: PM2Process[]
          error?: string
        }
        if (payload.error) {
          setStreamError(payload.error)
          return
        }
        updateProcesses(payload.items ?? [])
        setStreamError('')
      } catch {
        // The browser reconnects EventSource automatically; ignore one bad frame.
      }
    }
    stream.onerror = () => setStreamError('PM2 状态连接暂时中断，正在重连…')
    return () => stream.close()
  }, [refreshProcesses, root, updateProcesses, setStreamError])

  const parseEnvironment = () => {
    const env: Record<string, string> = {}
    for (const raw of envText.split('\n')) {
      const line = raw.trim()
      if (!line) continue
      const separator = line.indexOf('=')
      if (separator < 1) throw new Error('环境变量应按 KEY=value 每行填写。')
      env[line.slice(0, separator).trim()] = line.slice(separator + 1)
    }
    return env
  }
  const saveSettings = async (overwrite = false) => {
    if (!settings || settingsBusy) return
    setSettingsBusy(true)
    try {
      const response = await fetch('/api/v1/robot/pm2-registration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          root,
          settings: { ...settings, env: parseEnvironment() },
          overwrite
        })
      })
      const result = (await response.json()) as PM2RegistrationSettings & {
        error?: string
      }
      if (!response.ok)
        throw new Error(result.error || '保存后台运行配置失败。')
      setSettings(result)
      setNeedsApply(true)
      setSettingsOpen(false)
    } catch (reason) {
      setStreamError(operationErrorMessage(reason, '保存后台运行配置失败。'))
    } finally {
      setSettingsBusy(false)
    }
  }
  const register = async (overwrite = false) => {
    if (!settings || settingsBusy) return
    setTransferError('')
    setSettingsBusy(true)
    try {
      const response = await fetch('/api/v1/robot/pm2-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          root,
          settings: { ...settings, env: parseEnvironment() },
          overwrite
        })
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error || '注册后台服务失败。')
      setRegisterOpen(false)
      setNeedsApply(false)
      await Promise.all([refreshProcesses(), loadSettings()])
    } catch (reason) {
      setRegisterOpen(false)
      setTransferError(operationErrorMessage(reason, '注册后台服务失败。'))
    } finally {
      setSettingsBusy(false)
    }
  }
  const confirmProcessAction = async () => {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    setTransferError('')
    try {
      if (pendingAction.action === 'pm2-to-foreground') {
        const { id, pid } = pendingAction.process
        const response = await fetch('/api/v1/robot/pm2-registration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ root, foreground: { id, pid } })
        })
        const result = (await response.json()) as { error?: string }
        if (!response.ok) throw new Error(result.error || '切换到前台失败。')
        await refreshProcesses()
        return
      }
      if (
        await onProcessAction(pendingAction.action, pendingAction.process.id)
      ) {
        await refreshProcesses()
      }
    } catch (reason) {
      setTransferError(operationErrorMessage(reason, '后台操作未完成。'))
    } finally {
      setActionBusy(false)
      setPendingAction(null)
    }
  }
  const statusTone = (status: string) =>
    status === 'online'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
      : status === 'launching'
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
  const processActionsFor = (
    status: string
  ): Array<{
    action: string
    icon: WorkbenchIcon
    label: string
  }> => {
    const remove = { action: 'pm2-process-delete', icon: Trash2, label: '移除进程' }
    if (status === 'online') {
      return [
        { action: 'pm2-to-foreground', icon: Play, label: '转为前台运行' },
        { action: 'pm2-process-stop', icon: X, label: '停止' },
        { action: 'pm2-process-reload', icon: RefreshCw, label: '重载' },
        { action: 'pm2-process-restart', icon: RefreshCw, label: '重启' },
        remove
      ]
    }
    return [{ action: 'pm2-process-start', icon: Play, label: '启动' }, remove]
  }

  const registerLabel = foregroundRunning
    ? '转为后台运行'
    : needsApply
      ? '应用后台配置'
      : settings?.registered
        ? '更新后台服务'
        : '启动后台服务'

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 px-4 py-3">
        <div className="grid gap-1">
          <strong className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            PM2 后台运行
            <StatusDot active={items.some(item => item.status === 'online')} />
          </strong>
          {items.length > 0 && (
            <span className="text-xs text-slate-500">{items.length} 个进程</span>
          )}
        </div>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="inherit"
            className="gap-1.5"
            disabled={!settings || settingsBusy || actionBusy}
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="size-4" />
            编辑配置
          </Button>
          <Button variant="primary" size="inherit"
            className="gap-1.5"
            disabled={!settings || settingsBusy || actionBusy}
            onClick={() => setRegisterOpen(true)}
          >
            <Play className="size-4" />
            {registerLabel}
          </Button>
        </div>
      </header>
      {transferError && <p role="alert" className="text-sm text-red-600">{transferError}</p>}
      {streamError && (
        <p className="m-0 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          {streamError}
        </p>
      )}
      {items.length === 0 ? (
        <div className="grid min-h-28 place-items-center px-4 py-8 text-center text-xs text-slate-500">
          暂无后台进程
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map(item => (
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs"
              key={item.id}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <strong className="min-w-0 break-all text-slate-800">
                  {item.name}
                </strong>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ${statusTone(item.status)}`}
                >
                  <i className="inline-block size-1.5 rounded-full bg-current" />
                  {item.status}
                </span>
                <span className="font-mono text-slate-500">
                  PID {item.pid || '—'}
                </span>
                {item.pid > 0 &&
                  (item.status === 'online' || item.status === 'launching') && (
                    <span className="font-mono text-slate-500">
                      {item.runtime
                        ? `${item.runtime === 'bun' ? 'Bun' : 'Node.js'} ${item.runtimeVersion ? `v${item.runtimeVersion}` : '版本未知'}`
                        : '运行时待确认'}
                    </span>
                  )}
                <span className="font-mono text-slate-500">
                  CPU {item.cpu ? `${item.cpu.toFixed(1)}%` : '—'}
                </span>
                <span className="font-mono text-slate-500">
                  内存{' '}
                  {item.memory
                    ? `${(item.memory / 1024 / 1024).toFixed(1)} MB`
                    : '—'}
                </span>
                <span className="font-mono text-slate-500">
                  重启 {item.restarts}
                </span>
              </div>
              <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
                {processActionsFor(item.status).map(
                  ({ action, icon: ProcessIcon, label }) => {
                    if (action === 'pm2-process-start' && foregroundRunning) return null
                    return (
                      <button
                        aria-label={`${label} ${item.name}`}
                        className={cn(
                          'secondary-button gap-1.5',
                          action === 'pm2-process-delete' &&
                            'text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950'
                        )}
                        disabled={actionBusy || settingsBusy}
                        key={action}
                        onClick={() =>
                          setPendingAction({
                            action,
                            label: `${label} ${item.name}`,
                            confirmLabel: label,
                            note: action === 'pm2-to-foreground'
                              ? '将停止此后台进程并在前台启动机器人，期间会短暂离线。'
                              : `${label} PM2 进程 #${item.id}${action === 'pm2-process-delete' ? '；移除后可重新注册。' : '。'}`,
                            process: item
                          })
                        }
                        title={label}
                      >
                        <ProcessIcon className="size-3.5" />
                        <span>{label}</span>
                      </button>
                    )
                  }
                )}
                <Button variant="secondary" size="inherit"
                  className="gap-1.5"
                  onClick={onOpenLogs}
                  title="查看后台日志"
                >
                  <ClipboardList className="size-3.5" />
                  <span>后台日志</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal
        open={settingsOpen}
        onClose={() => !settingsBusy && setSettingsOpen(false)}
        ariaLabel="编辑后台配置"
      >
        <section className="modal-surface flex min-h-0 flex-col w-full max-w-lg gap-4 overflow-hidden">
          <header className="shrink-0">
            <strong>编辑后台配置</strong>
          </header>
          <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-1">
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              进程名称
              <TextInput
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={settings?.name ?? ''}
                onChange={event =>
                  setSettings(current =>
                    current ? { ...current, name: event.target.value } : current
                  )
                }
              />
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              启动文件
              <TextInput
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={settings?.script ?? ''}
                onChange={event =>
                  setSettings(current =>
                    current
                      ? { ...current, script: event.target.value }
                      : current
                  )
                }
                placeholder="./index.js"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-xs font-medium text-slate-600">
                最大重启次数
                <TextInput
                  className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  min="0"
                  max="1000"
                  type="number"
                  value={settings?.maxRestarts ?? 10}
                  onChange={event =>
                    setSettings(current =>
                      current
                        ? {
                            ...current,
                            maxRestarts: Number(event.target.value)
                          }
                        : current
                    )
                  }
                />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-slate-600">
                内存上限（可选）
                <TextInput
                  className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  value={settings?.maxMemory ?? ''}
                  onChange={event =>
                    setSettings(current =>
                      current
                        ? { ...current, maxMemory: event.target.value }
                        : current
                    )
                  }
                  placeholder="512M"
                />
              </label>
            </div>
            <label className="settings-switch-row">
              <span className="settings-switch">
                <input
                  checked={settings?.autorestart ?? true}
                  type="checkbox"
                  onChange={event =>
                    setSettings(current =>
                      current
                        ? { ...current, autorestart: event.target.checked }
                        : current
                    )
                  }
                />
              </span>
              <span className="settings-switch-copy">
                <strong>异常退出后自动重启</strong>
              </span>
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              环境变量（每行 KEY=value）
              <SourceTextarea
                file=".env"
                className="w-full min-h-24 font-mono resize-y rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm font-normal leading-5 text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                content={envText}
                onChange={setEnvText}
              />
            </label>
          </div>
          <footer className="flex shrink-0 justify-end gap-2">
            <Button variant="secondary" onClick={() => setSettingsOpen(false)}>
              取消
            </Button>
            <Button
              loading={settingsBusy}
              onClick={() =>
                settings?.customConfig
                  ? setOverwriteAction('save')
                  : void saveSettings()
              }
            >
              保存配置
            </Button>
          </footer>
        </section>
      </Modal>
      <ConfirmDialog
        open={registerOpen}
        title={registerLabel}
        message={`${settings?.name ?? '当前项目'} · ${settings?.script ?? './index.js'}。${
          foregroundRunning
            ? '将停止前台进程并由 PM2 启动，期间会短暂离线。'
            : settings?.registered
              ? '将更新 PM2 配置并启动或重启服务，运行中的机器人会短暂离线。'
              : '将通过 PM2 启动后台服务。'
        }`}
        confirmLabel={registerLabel}
        busy={settingsBusy}
        onCancel={() => !settingsBusy && setRegisterOpen(false)}
        onConfirm={() =>
          settings?.customConfig
            ? (setRegisterOpen(false), setOverwriteAction('apply'))
            : void register()
        }
      />
      <ConfirmDialog
        open={Boolean(overwriteAction)}
        title="接管自定义 PM2 配置"
        message="检测到 pm2.config.cjs 不是 AlemonX 生成的配置。继续会覆盖该文件并由 AlemonX 管理；请先确认自定义字段不再需要。"
        confirmLabel="接管并覆盖"
        destructive
        busy={settingsBusy}
        onCancel={() => !settingsBusy && setOverwriteAction(null)}
        onConfirm={() => {
          const action = overwriteAction
          setOverwriteAction(null)
          if (action === 'save') void saveSettings(true)
          if (action === 'apply') void register(true)
        }}
      />
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.label ?? ''}
        message={pendingAction?.note ?? ''}
        confirmLabel={pendingAction?.confirmLabel}
        destructive={pendingAction?.action === 'pm2-process-delete'}
        busy={actionBusy}
        onCancel={() => !actionBusy && setPendingAction(null)}
        onConfirm={() => void confirmProcessAction()}
      />
    </section>
  )
}
