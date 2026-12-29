import { TextInput } from './ui/fields'
import { useCallback, useEffect, useState } from 'react'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import cn from 'classnames'
import { ClipboardList, Pencil, Play, X } from './icons'
import { Button } from './Button'
import { SourceTextarea } from './SourceTextarea'
import { Modal } from './Modal'
import { type ScriptControlItem } from './dashboardProjectUtils'

export function ScriptControlCard({
  root,
  onOpenLogs
}: {
  root: string
  onOpenLogs: (taskId: string) => void
}) {
  const [items, setItems] = useState<ScriptControlItem[]>([])
  const [collapsed, setCollapsed] = useState(true)
  const [error, setError] = useState('')
  const [busyScript, setBusyScript] = useState('')
  const [editing, setEditing] = useState<{
    previousName: string
    name: string
    command: string
  } | null>(null)
  const load = useCallback(
    async (includeRecord = false, signal?: AbortSignal) => {
      if (!root) return
      try {
        const query = new URLSearchParams({ root })
        if (includeRecord) query.set('record', '1')
        const response = await fetch(`/api/v1/robot/scripts?${query}`, {
          signal
        })
        const result = (await response.json()) as {
          items?: ScriptControlItem[]
          error?: string
        }
        if (signal?.aborted) return
        if (!response.ok)
          throw new Error(result.error || '无法读取 package.json 脚本。')
        setItems(result.items ?? [])
        setError('')
        return result.items ?? []
      } catch (reason) {
        if (signal?.aborted) return
        setError(operationErrorMessage(reason, '无法读取 package.json 脚本。'))
        return []
      }
    },
    [root, setError, setItems]
  )
  useEffect(() => {
    const controller = new AbortController()
    void load(false, controller.signal)
    return () => controller.abort()
  }, [load])
  const running = items.some(item => item.running)
  useEffect(() => {
    if (!running) return
    const controller = new AbortController()
    const poll = async () => {
      await load(false, controller.signal)
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 1000)
    }
    let timer = window.setTimeout(poll, 1000)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [running, load])
  const control = async (script: string, action: 'run' | 'stop') => {
    if (busyScript) return
    setBusyScript(script)
    try {
      const response = await fetch('/api/v1/robot/scripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root, script, action })
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error || '脚本操作失败。')
      await load()
    } catch (reason) {
      setError(operationErrorMessage(reason, '脚本操作失败。'))
    } finally {
      setBusyScript('')
    }
  }
  const openLogs = async (script: string) => {
    const records = (await load(true)) ?? []
    const item = records.find(candidate => candidate.name === script)
    if (!item?.taskId) {
      setError('该脚本暂时没有执行日志。')
      return
    }
    onOpenLogs(item.taskId)
  }
  const saveScript = async () => {
    if (!editing || busyScript) return
    setBusyScript(editing.previousName)
    try {
      const response = await fetch('/api/v1/robot/scripts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root, ...editing })
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error || '保存脚本失败。')
      setEditing(null)
      await load()
    } catch (reason) {
      setError(operationErrorMessage(reason, '保存脚本失败。'))
    } finally {
      setBusyScript('')
    }
  }
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header
        className={cn(
          'flex cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3',
          !collapsed && 'border-b border-slate-200'
        )}
        role="button"
        tabIndex={0}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(value => !value)}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            setCollapsed(value => !value)
          }
        }}
      >
        <div className="grid gap-1">
          <strong className="text-sm font-semibold text-slate-800">
            脚本控制
          </strong>
        </div>
        <span className="text-xs text-slate-400">
          {items.length} 个脚本 · {collapsed ? '展开' : '收起'}
        </span>
      </header>
      {!collapsed && error && (
        <p className="m-0 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          {error}
        </p>
      )}
      {!collapsed &&
        (items.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            package.json 暂未声明脚本。
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map(item => (
              <div
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs"
                key={item.name}
              >
                <div className="min-w-0 wrap-anywhere">
                  <strong className="text-slate-800">{item.name}</strong>
                  <code className="ml-2 text-slate-500">{item.command}</code>
                </div>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5',
                    item.running
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  )}
                >
                  {item.running ? '运行中' : '未运行'}
                </span>
                <div className="ml-auto flex max-w-full flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="inherit"
                    className="gap-1"
                    disabled={Boolean(busyScript)}
                    onClick={event => {
                      event.stopPropagation()
                      void control(item.name, item.running ? 'stop' : 'run')
                    }}
                  >
                    {item.running ? (
                      <X className="size-3.5" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                    {item.running ? '停止' : '执行'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="inherit"
                    className="gap-1"
                    disabled={Boolean(busyScript)}
                    onClick={event => {
                      event.stopPropagation()
                      void openLogs(item.name)
                    }}
                  >
                    <ClipboardList className="size-3.5" />
                    日志
                  </Button>
                  <Button
                    variant="ghost"
                    size="inherit"
                    className="gap-1"
                    disabled={Boolean(busyScript)}
                    onClick={event => {
                      event.stopPropagation()
                      setEditing({
                        previousName: item.name,
                        name: item.name,
                        command: item.command
                      })
                    }}
                  >
                    <Pencil className="size-3.5" />
                    编辑
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ))}
      <Modal
        open={Boolean(editing)}
        onClose={() => !busyScript && setEditing(null)}
        ariaLabel="编辑脚本"
      >
        <section className="modal-surface flex min-h-0 flex-col w-full max-w-lg gap-4 overflow-hidden">
          <header className="shrink-0">
            <strong>编辑脚本</strong>
            <p className="mt-1 text-xs text-slate-500">
              保存后在下一次执行时生效；已运行的脚本不会被改动。
            </p>
          </header>
          <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-1">
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              脚本名称
              <TextInput
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                value={editing?.name ?? ''}
                onChange={event =>
                  setEditing(current =>
                    current ? { ...current, name: event.target.value } : current
                  )
                }
              />
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-600">
              命令
              <SourceTextarea
                file="command.sh"
                className="w-full min-h-24 font-mono resize-y rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm font-normal leading-5 text-slate-800 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                content={editing?.command ?? ''}
                onChange={command =>
                  setEditing(current =>
                    current ? { ...current, command } : current
                  )
                }
              />
            </label>
          </div>
          <footer className="flex shrink-0 justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button
              loading={Boolean(busyScript)}
              onClick={() => void saveScript()}
            >
              保存
            </Button>
          </footer>
        </section>
      </Modal>
    </section>
  )
}
