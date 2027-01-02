import { PlanChanges } from './RobotMaintenance'
import { preflight, reviewUpdate, type Plan } from '../store/robotTransfer'
import { useState } from 'react'
import { Loader2, RefreshCw } from './icons'
import { useLazyLocalPackageVersionsQuery } from '../store/workspaceApi'
import type { BackpackPackageUpdateProps } from './BackpackPackageUpdate.d'

export function BackpackPackageUpdate({
  root,
  name,
  busy,
  status,
  onSafeUpdate,
  onReplace,
  onRefresh
}: BackpackPackageUpdateProps) {
  const [phase, setPhase] = useState<'idle' | 'checking' | 'updating'>('idle')
  const [message, setMessage] = useState('')
  const [plan, setPlan] = useState<Plan>()
  const [failed, setFailed] = useState(false)
  const [readVersions] = useLazyLocalPackageVersionsQuery()
  const update = async () => {
    if (busy || phase !== 'idle') return
    setPlan(undefined)
    setMessage('')
    setFailed(false)
    setPhase('checking')
    try {
      const result = await readVersions(
        { root, package: name, page: 1 },
        false
      ).unwrap()
      if (!result.latest)
        throw new Error('未找到可更新的版本，请进入插件详情查看。')
      const current = result.current
      const latest = result.latest
      const same =
        current === latest ||
        (result.source === 'git' &&
          current.length >= 7 &&
          latest.startsWith(current))
      if (same) {
        setMessage('已是最新版本')
        return
      }
      let request = ''
      if (result.source === 'git') {
        const preview = await preflight(root, name)
        setPlan(preview)
        if (preview.dataFiles?.length || !preview.allowed) throw new Error(preview.advice)
        if (preview.target !== latest || preview.current !== current)
          throw new Error('版本已变化，请重新检查')
        if (result.dirty || result.ahead || status?.dirty || status?.ahead)
          throw new Error('有本地修改或领先提交，请进入插件详情处理后再更新。')
        const approval = reviewUpdate(name, preview)
        if (!approval) {
          setMessage('已取消迁移，插件未更新')
          return
        }
        request = JSON.stringify({ plans: [approval] })
      } else if (result.dirty || result.ahead || status?.dirty || status?.ahead) {
        throw new Error('有本地修改或领先提交，请进入插件详情处理后再更新。')
      }
      setPhase('updating')
      if (
        !(await (result.source === 'git'
          ? onSafeUpdate(request)
          : onReplace(name, latest)))
      )
        throw new Error('更新失败，请查看任务记录后重试。')
      setMessage('更新完成')
      onRefresh()
    } catch (reason) {
      setFailed(true)
      const error = reason as { data?: { error?: string }; message?: string }
      setMessage(error.data?.error || error.message || '检查更新失败，请重试。')
    } finally {
      setPhase('idle')
    }
  }
  return (
    <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
      {message && (
        <span
          role={failed ? 'alert' : 'status'}
          className={
            failed
              ? 'text-xs text-amber-700 dark:text-amber-300'
              : 'text-xs text-(--theme-text-secondary)'
          }
        >
          {message}
        </span>
      )}
      <PlanChanges plan={plan} />
      <button
        type="button"
        className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-50 dark:hover:bg-slate-700"
        disabled={busy || phase !== 'idle'}
        onClick={() => void update()}
        aria-label={`更新 ${name}`}
        title="检查最新版本并安全更新"
      >
        {phase === 'idle' ? (
          <RefreshCw className="size-3.5" />
        ) : (
          <Loader2 className="size-3.5 animate-spin" />
        )}
        {phase === 'checking'
          ? '检查中…'
          : phase === 'updating'
            ? '更新中…'
            : '更新'}
      </button>
    </div>
  )
}
