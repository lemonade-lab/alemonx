import { preflight, reviewUpdate } from '../../store/robotTransfer'
import { pluginState, useInspection } from '../../hooks/useInspection'
import { Button } from '../../components/Button'
import { TextInput } from '../../components/ui/fields'
import { BackpackPackageUpdate } from '../../components/BackpackPackageUpdate'
import { useNavigationState } from '../../hooks/useNavigationState'
import { useEffect, useState } from 'react'
import cn from 'classnames'
import {
  Archive,
  ChevronRight,
  Loader2,
  Eye,
  EyeOff,
  GitBranch,
  Package,
  Play,
  RefreshCw,
  Search,
  Trash2,
  X,
  GripVertical
} from '../../components/icons'
import { RobotPanel } from '../../components/RobotPanel'
import { EmptyState } from '../../components/EmptyState'
import { BackpackFolderInstall } from '../../components/BackpackFolderInstall'
import {
  useLocalPackageStatusesQuery,
  usePackageManifestQuery,
  useRobotAppsQuery
} from '../../store/workspaceApi'
import { BackpackPackageManager } from '../../components/BackpackPackageManager'

export function BackpackPanel({
  root,
  items,
  loading,
  failed,
  onRefresh,
  onClone,
  busy,
  onSetPrivate,
  onSaveConfig,
  onConfigChanged,
  onSetAppEnabled,
  onMoveApp,
  onRemove,
  onReplace,
  onPackageAction,
  onOpenLogs
}: {
  root: string
  items: Array<{
    name: string
    version?: string
    description?: string
    path: string
    valid: boolean
  }>
  loading: boolean
  failed: boolean
  onRefresh: () => void
  onOpenPlugins: () => void
  onClone: () => void
  busy: boolean
  onSetPrivate: (enabled: boolean) => Promise<boolean>
  onSaveConfig: (
    packageName: string,
    values: Record<string, unknown>
  ) => Promise<boolean>
  onConfigChanged: () => Promise<void>
  onSetAppEnabled: (packageName: string, enabled: boolean) => Promise<unknown>
  onMoveApp: (
    source: string,
    target: string,
    after: boolean
  ) => Promise<unknown>
  onRemove: (packageName: string) => Promise<void>
  onReplace: (
    packageName: string,
    version: string,
    force?: boolean
  ) => Promise<boolean>
  onPackageAction: (
    action: string,
    packageName: string,
    value?: string
  ) => Promise<boolean>
  onOpenLogs: () => void
}) {
  const [selectedName, setSelectedName] = useNavigationState<string>(
    'backpack.package',
    [root],
    ''
  )
  const [selectedNames, setSelectedNames] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useNavigationState<
    'all' | 'enabled' | 'attention' | 'dirty'
  >('backpack.filter', [root], 'all', ['all', 'enabled', 'attention', 'dirty'])
  const [appToggleBusy, setAppToggleBusy] = useState('')
  const [privacyToggleBusy, setPrivacyToggleBusy] = useState(false)
  const { currentData: appsData, refetch: refetchApps } = useRobotAppsQuery(
    root,
    {
      skip: !root
    }
  )
  const {
    data: manifest,
    isFetching: manifestLoading,
    refetch: refetchManifest
  } = usePackageManifestQuery(root, { skip: !root })
  const { data: statuses } = useLocalPackageStatusesQuery(root, { skip: !root })
  const [draggedApp, setDraggedApp] = useState('')
  const [dropTarget, setDropTarget] = useState<{
    name: string
    after: boolean
  } | null>(null)
  const [reorderBusy, setReorderBusy] = useState(false)
  const [reorderError, setReorderError] = useState('')
  const appPositions = new Map(
    appsData?.items.map((name, index) => [name, index])
  )
  const enabledApps = new Set(appsData?.items ?? [])
  const statusByName = new Map(
    (statuses?.items ?? []).map(status => [status.name, status])
  )
  const visibleItems = [...items]
    .filter(item => {
      const status = statusByName.get(item.name)
      const needle = query.trim().toLowerCase()
      if (
        needle &&
        !`${item.name} ${item.description ?? ''}`.toLowerCase().includes(needle)
      )
        return false
      // The apps query is available before the richer status diagnostic, so
      // this filter must remain useful while diagnostics are still loading.
      if (filter === 'enabled') return enabledApps.has(item.name)
      if (filter === 'attention') return Boolean(status?.issues.length)
      if (filter === 'dirty') return Boolean(status?.dirty)
      return true
    })
    .sort((left, right) => {
      const leftPosition = appPositions.get(left.name)
      const rightPosition = appPositions.get(right.name)
      if (leftPosition !== undefined || rightPosition !== undefined)
        return (leftPosition ?? Infinity) - (rightPosition ?? Infinity)
      const leftStatus = statusByName.get(left.name)
      const rightStatus = statusByName.get(right.name)
      const priority = (status?: { issues: string[]; enabled: boolean }) =>
        (status?.issues.length ? 2 : 0) + (status?.enabled ? 1 : 0)
      return (
        priority(rightStatus) - priority(leftStatus) ||
        left.name.localeCompare(right.name)
      )
    })
  const canReorder = !busy && !reorderBusy && !appToggleBusy
  const sortableItems = visibleItems.filter(
    item => item.valid && enabledApps.has(item.name)
  )
  const reorderApp = async (source: string, target: string, after: boolean) => {
    if (!canReorder || !source || source === target) return
    setReorderBusy(true)
    setReorderError('')
    try {
      await onMoveApp(source, target, after)
      await Promise.all([refetchApps(), onConfigChanged()])
    } catch {
      setReorderError('保存插件顺序失败，请刷新后重试。')
    } finally {
      setReorderBusy(false)
    }
  }
  const isPrivateBackpack = Boolean(
    manifest?.private &&
    manifest.workspacesEnabled &&
    manifest.workspaces?.includes('packages/*')
  )
  useEffect(() => {
    if (
      !loading &&
      !failed &&
      selectedName &&
      !items.some(item => item.name === selectedName)
    )
      setSelectedName('')
  }, [items, loading, failed, selectedName, setSelectedName])
  useEffect(() => {
    setSelectedNames(current =>
      current.filter(name => items.some(item => item.name === name))
    )
  }, [items, setSelectedNames])
  const selected = items.find(item => item.name === selectedName)
  const inspection = useInspection(selected ? undefined : root)
  const toggleApp = async (packageName: string, enabled: boolean) => {
    if (!root) return
    setAppToggleBusy(packageName)
    try {
      await onSetAppEnabled(packageName, enabled)
      await Promise.all([refetchApps(), onConfigChanged()])
    } finally {
      setAppToggleBusy('')
    }
  }
  const toggleBackpackPrivacy = async () => {
    if (!manifest || privacyToggleBusy) return
    setPrivacyToggleBusy(true)
    try {
      if (await onSetPrivate(!isPrivateBackpack)) await refetchManifest()
    } finally {
      setPrivacyToggleBusy(false)
    }
  }
  const setSelectedApps = async (enabled: boolean) => {
    for (const name of selectedNames) await toggleApp(name, enabled)
    setSelectedNames([])
  }
  const [reviewing, setReviewing] = useState(false)
  const syncSelectedSafely = async () => {
    if (busy || reviewing) return
    setReviewing(true)
    const plans: NonNullable<ReturnType<typeof reviewUpdate>>[] = []
    const skipped: string[] = []
    try {
      for (const name of selectedNames) {
        try {
          const plan = await preflight(root, name)
          if (!plan.allowed) {
            skipped.push(name + ' · ' + plan.advice)
            continue
          }
          const approval = reviewUpdate(name, plan)
          if (approval) plans.push(approval)
          else skipped.push(name + ' · 已取消迁移')
        } catch (error) {
          skipped.push(name + ' · ' + (error instanceof Error ? error.message : '预检失败'))
        }
      }
      if (skipped.length) window.alert('以下插件未更新\n' + skipped.join('\n'))
      if (!plans.length) return
      if (await onPackageAction('safe-update-backpack-plugins', '', JSON.stringify({ plans }))) {
        setSelectedNames(current => current.filter(n => !plans.some(p => p.name === n)))
      }
      onRefresh()
    } finally {
      setReviewing(false)
    }
  }
  if (selected)
    return (
      <BackpackPackageManager
        key={`${root}:${selected.name}`}
        root={root}
        item={selected}
        busy={busy}
        onSave={onSaveConfig}
        onRemove={onRemove}
        onReplace={onReplace}
        onPackageAction={onPackageAction}
        onOpenLogs={onOpenLogs}
        onBack={() => setSelectedName('')}
        onRefresh={onRefresh}
      />
    )
  return (
    <RobotPanel
      className="backpack-panel"
      icon={<Archive className="size-4" />}
      title="背包"
      description={<span title={`${root}/packages`}>packages</span>}
      actions={
        <>
          <button
            type="button"
            className={cn(
              'secondary-button min-h-9 gap-1.5',
              isPrivateBackpack && 'border-brand-300 bg-brand-50 text-brand-700'
            )}
            disabled={!manifest || manifestLoading || privacyToggleBusy || busy}
            onClick={() => void toggleBackpackPrivacy()}
            aria-pressed={isPrivateBackpack}
            title={isPrivateBackpack ? '切换为公开背包' : '切换为私有背包'}
          >
            {privacyToggleBusy || manifestLoading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : isPrivateBackpack ? (
              <EyeOff className="size-3.5" />
            ) : (
              <Eye className="size-3.5" />
            )}
            {isPrivateBackpack ? '私有' : '公开'}
            <span
              className={cn(
                'relative ml-0.5 inline-flex shrink-0 items-center rounded-full transition',
                isPrivateBackpack ? 'bg-brand-600' : 'bg-slate-300'
              )}
              style={{
                boxSizing: 'border-box',
                height: 16,
                padding: 2,
                width: 28
              }}
              aria-hidden="true"
            >
              <span
                className="block shrink-0 rounded-full bg-white shadow-sm transition-transform"
                style={{
                  height: 12,
                  transform: `translateX(${isPrivateBackpack ? 12 : 0}px)`,
                  width: 12
                }}
              />
            </span>
          </button>
          <Button variant="secondary" size="inherit"
            className="min-h-9 gap-1.5"
            onClick={onClone}
          >
            <GitBranch className="size-3.5" />
            克隆
          </Button>
          <BackpackFolderInstall
            key={root}
            root={root}
            disabled={busy}
            onInstalled={onRefresh}
          />
          <Button variant="icon" size="inherit"
            className="size-9 shrink-0 p-0"
            disabled={loading}
            onClick={onRefresh}
            aria-label="刷新背包"
            title="刷新背包"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
          </Button>
        </>
      }
    >
      <div className="grid gap-2">
        {loading ? (
          <p className="grid min-h-32 place-items-center text-sm text-slate-500">
            正在读取本地插件包…
          </p>
        ) : items.length ? (
          <div className="grid min-w-0 gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex h-9 min-w-0 flex-[1_1_9rem] items-center gap-2 rounded-lg bg-slate-100 px-3 focus-within:ring-2 focus-within:ring-brand-500">
                <Search className="size-3.5 text-slate-400" />
                <TextInput
                  className="h-8 min-w-0 flex-1 bg-transparent text-xs outline-none"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder="搜索插件"
                  aria-label="搜索插件"
                />
              </label>
              {(
                [
                  ['all', '全部'],
                  ['enabled', '已启用'],
                  ['attention', '需处理'],
                  ['dirty', '本地改动']
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  className={cn(
                    'min-h-8 rounded-md px-2.5 text-xs font-medium transition-colors',
                    filter === value
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300'
                      : 'text-slate-600 hover:bg-slate-100'
                  )}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
              <span className="self-center px-1 text-[11px] text-slate-500">
                {visibleItems.length}/{items.length}
              </span>
            </div>
            {selectedNames.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 p-2 text-xs text-brand-800">
                已选择 {selectedNames.length} 个插件
                <Button variant="secondary" size="inherit"
                  className="text-xs"
                  disabled={Boolean(appToggleBusy)}
                  onClick={() => void setSelectedApps(true)}
                >
                  批量启用
                </Button>
                <Button variant="secondary" size="inherit"
                  className="text-xs"
                  disabled={Boolean(appToggleBusy)}
                  onClick={() => void setSelectedApps(false)}
                >
                  批量停用
                </Button>
                <Button variant="secondary" size="inherit"
                  className="text-xs"
                  disabled={busy || reviewing}
                  onClick={() => void syncSelectedSafely()}
                >
                  {reviewing ? '正在检查并更新…' : '安全更新 Git 插件'}
                </Button>
                <Button variant="ghost" size="inherit"
                  className="text-xs"
                  onClick={() => setSelectedNames([])}
                >
                  取消选择
                </Button>
              </div>
            )}
            {reorderError && (
              <p role="alert" className="m-0 text-xs text-red-600">
                {reorderError}
              </p>
            )}
            {sortableItems.length > 1 && (
              <p className="m-0 text-xs text-slate-500" role="status">
                {reorderBusy ? '正在保存加载顺序…' : ''}
              </p>
            )}
            {visibleItems.length === 0 && (
              <p className="m-0 py-8 text-center text-sm text-slate-500">
                没有符合条件的插件
              </p>
            )}
            <div
              data-backpack-list
              className="min-w-0 divide-y divide-slate-200/60 dark:divide-slate-700/50"
            >
              {visibleItems.map(item => {
                const enabled = enabledApps.has(item.name)
                const status = statusByName.get(item.name)
                const sortable =
                  item.valid &&
                  enabledApps.has(item.name) &&
                  sortableItems.length > 1
                const marker =
                  dropTarget?.name === item.name ? dropTarget : null
                return (
                  <article
                    className={cn(
                      'relative flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-2 py-3.5 transition-colors hover:bg-(--theme-surface-hover) focus-within:bg-(--theme-surface-hover)',
                      draggedApp === item.name && 'opacity-50',
                      marker &&
                        'after:pointer-events-none after:absolute after:inset-x-0 after:h-0.5 after:rounded-full after:bg-brand-500',
                      marker &&
                        (marker.after ? 'after:bottom-0' : 'after:top-0')
                    )}
                    key={item.path}
                    onDragOver={event => {
                      if (
                        !canReorder ||
                        !sortable ||
                        !draggedApp ||
                        draggedApp === item.name
                      )
                        return
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'move'
                      const bounds = event.currentTarget.getBoundingClientRect()
                      const after =
                        event.clientY >= bounds.top + bounds.height / 2
                      if (!marker || marker.after !== after)
                        setDropTarget({ name: item.name, after })
                    }}
                    onDragLeave={event => {
                      if (
                        marker &&
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null
                        )
                      )
                        setDropTarget(null)
                    }}
                    onDrop={event => {
                      if (
                        !canReorder ||
                        !sortable ||
                        !draggedApp ||
                        draggedApp === item.name
                      )
                        return
                      event.preventDefault()
                      const bounds = event.currentTarget.getBoundingClientRect()
                      const after =
                        event.clientY >= bounds.top + bounds.height / 2
                      setDropTarget(null)
                      setDraggedApp('')
                      void reorderApp(draggedApp, item.name, after)
                    }}
                  >
                    <div className="flex min-w-48 flex-[1_1_16rem] items-center gap-1">
                      <label className="flex shrink-0 items-center rounded p-1">
                        <input
                          type="checkbox"
                          className="size-3.5 accent-brand-600"
                          aria-label={`选择 ${item.name}`}
                          checked={selectedNames.includes(item.name)}
                          onChange={event =>
                            setSelectedNames(current =>
                              event.target.checked
                                ? [...current, item.name]
                                : current.filter(name => name !== item.name)
                            )
                          }
                        />
                      </label>

                      {sortable && (
                        <button
                          type="button"
                          draggable={canReorder}
                          aria-disabled={!canReorder}
                          className="shrink-0 cursor-grab rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-brand-600 active:cursor-grabbing"
                          aria-label={`调整 ${item.name} 的加载顺序`}
                          title="拖拽调整顺序，或使用上下方向键"
                          onDragStart={event => {
                            event.dataTransfer.effectAllowed = 'move'
                            event.dataTransfer.setData('text/plain', item.name)
                            setDraggedApp(item.name)
                          }}
                          onDragEnd={() => {
                            setDraggedApp('')
                            setDropTarget(null)
                          }}
                          onKeyDown={event => {
                            if (
                              !canReorder ||
                              (event.key !== 'ArrowUp' &&
                                event.key !== 'ArrowDown')
                            )
                              return
                            event.preventDefault()
                            const after = event.key === 'ArrowDown'
                            const index = sortableItems.findIndex(
                              row => row.name === item.name
                            )
                            const target =
                              sortableItems[index + (after ? 1 : -1)]
                            if (target)
                              void reorderApp(item.name, target.name, after)
                          }}
                        >
                          <GripVertical className="size-4" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="group flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-brand-600"
                        title={item.path}
                        onClick={() => setSelectedName(item.name)}
                      >
                        <Package
                          aria-hidden="true"
                          className="size-4 shrink-0 text-slate-400"
                        />
                        <div className="grid min-w-0 flex-1 gap-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <strong className="max-w-full truncate text-sm font-semibold text-slate-800 group-hover:text-brand-700">
                              {item.name}
                            </strong>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1 text-xs',
                                enabled
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500'
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-current"
                              />
                              {enabled ? '已启用' : '未启用'}
                            </span>
                          </div>
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="text-xs">{pluginState(inspection, item.name)}</span>
                            {item.version && (
                              <span className="shrink-0 tabular-nums">
                                v{item.version}
                              </span>
                            )}
                            {status?.source === 'git' && (
                              <span className="max-w-full truncate">
                                Git {status.branch || '未检出分支'} ·{' '}
                                {status.current || '提交未知'}
                              </span>
                            )}
                            {item.valid && item.description && (
                              <span
                                className="max-w-full truncate"
                                title={item.description}
                              >
                                {item.description}
                              </span>
                            )}
                          </div>
                          {!item.valid || Boolean(status?.issues.length) ? (
                            <span
                              className="truncate text-xs text-amber-700 dark:text-amber-300"
                              title={status?.issues.join('；')}
                            >
                              {item.valid
                                ? status?.issues.join('；')
                                : '缺少有效 package.json'}
                            </span>
                          ) : null}
                        </div>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-slate-400"
                        />
                      </button>
                    </div>
                    <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5">
                      {item.valid && (
                        <BackpackPackageUpdate
                          key={`${root}:${item.name}`}
                          root={root}
                          name={item.name}
                          status={statusByName.get(item.name)}
                          busy={busy}
                          onSafeUpdate={message =>
                            onPackageAction(
                              'safe-update-backpack-plugins',
                              item.name,
                              message
                            )
                          }
                          onReplace={onReplace}
                          onRefresh={onRefresh}
                        />
                      )}
                      {item.valid && (
                        <button
                          className={cn(
                            'inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-50',
                            enabled
                              ? 'text-slate-600 hover:bg-slate-100'
                              : 'text-brand-700 hover:bg-brand-50 dark:text-brand-300'
                          )}
                          disabled={appToggleBusy === item.name}
                          title={
                            enabledApps.has(item.name)
                              ? '停用后，下次启动将不再加载此模块。'
                              : '启用后，机器人会在下次启动时加载此模块。'
                          }
                          onClick={() =>
                            void toggleApp(
                              item.name,
                              !enabledApps.has(item.name)
                            )
                          }
                        >
                          {appToggleBusy === item.name ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : enabledApps.has(item.name) ? (
                            <X className="size-3.5" />
                          ) : (
                            <Play className="size-3.5" />
                          )}
                          {appToggleBusy === item.name
                            ? '切换中…'
                            : enabledApps.has(item.name)
                              ? '停用'
                              : '启用'}
                        </button>
                      )}
                      {!item.valid && (
                        <button
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-red-200 px-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={busy}
                          onClick={() => void onRemove(item.name)}
                          title="删除安装失败遗留的目录"
                        >
                          <Trash2 className="size-3.5" />
                          删除
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={
              <Archive className="size-6 text-slate-400 dark:text-slate-500" />
            }
            title={failed ? '暂时无法读取背包' : 'packages 目录暂无本地插件'}
            description={
              failed
                ? '请检查 packages 目录后刷新重试。'
                : 'npm 插件见「配置 → 高级 → 运行与模块」'
            }
          />
        )}
      </div>
    </RobotPanel>
  )
}
