import '../../styles/features/plugin-development.css'
import { NativeSelect } from '../../components/ui/fields'
import cn from 'classnames'
import {
  CheckCircle2,
  Circle,
  Loader2,
  Code2,
  Folder,
  Globe,
  HardDrive,
  Network,
  Package,
  Plus,
  Shield,
  Trash2
} from '../../components/icons'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { DownloadProgress } from '../../components/DownloadProgress'
import { Modal } from '../../components/Modal'
import {
  SidebarWindowActions,
  SidebarWindowSectionNav
} from '../../components/SidebarWindow'
import { type SetupPlugin } from '../../store/workspaceApi'
import { DirectoryPicker } from '../../components/DirectoryPicker'
import { PluginUploadDropzone } from '../../components/SetupPluginCenter'
import { usePluginManagement } from './usePluginManagement'
import { setupPluginIcon } from '../workbench/workbenchHelpers'

export function SystemPluginCenter({
  plugins,
  pluginsLoading,
  onOpen,
  onRefresh,
  sidebarLayout = false
}: {
  plugins: SetupPlugin[]
  pluginsLoading: boolean
  onOpen: (id: string) => void
  onRefresh: () => void
  sidebarLayout?: boolean
}) {
  const pluginManagement = usePluginManagement({
    sidebarLayout,
    plugins,
    onRefresh
  })
  const {
    clearingDownloadCache,
    downloadCacheSummary,
    clearDownloads,
    registeringDevelopment,
    setDevelopmentFinderOpen,
    pluginView,
    setPluginView,
    developerMode,
    isDevelopmentView,
    developmentItems,
    runningDevelopment,
    runDevelopmentAction,
    showDevelopmentLogs,
    removingDevelopment,
    removeDevelopmentSession,
    uploadingPluginArchive,
    uploadPluginArchive,
    pluginUploadError,
    visiblePlugins,
    installedSystemPluginIDs,
    installing,
    install,
    migrating,
    migratePlugin,
    isLoading,
    toggle,
    manageVersions,
    uninstalling,
    uninstall,
    marketLoading,
    marketFetching,
    isDevelopmentLoading,
    isDevelopmentFetching,
    message,
    installTarget,
    setInstallTarget,
    releasesFetching,
    releaseOptions,
    selectedVersion,
    setSelectedVersion,
    setSelectedAsset,
    selectedAsset,
    archiveAssets,
    confirmInstall,
    developmentFinderOpen,
    registerDevelopmentPath,
    developmentLogTarget,
    setDevelopmentLogTarget,
    setDevelopmentLog,
    developmentLog,
    versionTarget,
    setVersionTarget,
    cacheSummary,
    versionsFetching,
    versionItems,
    switching,
    switchCachedVersion,
    removeCachedVersion,
    cleaningCache,
    cleanupCache,
    refreshVersions
  } = pluginManagement

  const persistentActions = (
    <>
      <Button
        variant="secondary"
        size="sm"
        aria-label={sidebarLayout ? '清理下载缓存' : undefined}
        className={sidebarLayout ? 'sidebar-window-action' : undefined}
        disabled={clearingDownloadCache || !downloadCacheSummary?.entries}
        onClick={() => void clearDownloads()}
        title={
          downloadCacheSummary
            ? `${(downloadCacheSummary.bytes / 1024 / 1024).toFixed(1)} MB · ${downloadCacheSummary.entries} 项下载缓存`
            : '正在读取下载缓存'
        }
      >
        {sidebarLayout && <Trash2 className="size-4" />}
        {sidebarLayout ? (
          <>
            <span data-rail-full>{clearingDownloadCache ? '清理缓存中…' : '清理下载缓存'}</span>
            <span data-rail-short aria-hidden="true">{clearingDownloadCache ? '清理中' : '清缓存'}</span>
          </>
        ) : downloadCacheSummary
            ? `${(downloadCacheSummary.bytes / 1024 / 1024).toFixed(1)} MB · ${downloadCacheSummary.entries} 项`
            : '正在读取…'}
        {!sidebarLayout && (clearingDownloadCache ? '清理中…' : '清理下载缓存')}
      </Button>
    </>
  )
  const developmentAction = (
    <Button
      variant="secondary"
      size="sm"
      disabled={registeringDevelopment}
      onClick={() => setDevelopmentFinderOpen(true)}
      className="shrink-0"
    >
      <Code2 className="mr-1 size-3.5" />
      {registeringDevelopment ? '正在登记…' : '开发插件'}
    </Button>
  )
  return (
    <section className="workspace-content system-feature-page mx-auto max-w-215 flex flex-col gap-4">
      {sidebarLayout && (
        <SidebarWindowSectionNav>
          <button
            type="button"
            aria-current={pluginView === 'mine' ? 'page' : undefined}
            onClick={() => setPluginView('mine')}
          >
            <HardDrive className="size-4" /> 我的
          </button>
          <button
            type="button"
            aria-current={pluginView === 'market' ? 'page' : undefined}
            onClick={() => setPluginView('market')}
          >
            <Globe className="size-4" /> 市场
          </button>
          {developerMode && (
            <button
              type="button"
              aria-current={pluginView === 'development' ? 'page' : undefined}
              onClick={() => setPluginView('development')}
            >
              <Code2 className="size-4" /> 开发
            </button>
          )}
        </SidebarWindowSectionNav>
      )}
      {sidebarLayout ? (
        pluginView === 'mine' && (
          <SidebarWindowActions>
            <div className="grid gap-1.5">{persistentActions}</div>
          </SidebarWindowActions>
        )
      ) : (
        <header className="system-feature-header">
          <span className="system-feature-header-icon bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
            <Package className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
              插件中心
            </strong>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">
              管理系统级插件与扩展能力
            </span>
          </div>
          <div className="flex gap-2">
            {persistentActions}
            {developerMode && developmentAction}
          </div>
        </header>
      )}
      {isDevelopmentView && (
        <button
          type="button"
          className="setup-plugin-development-add"
          disabled={registeringDevelopment}
          onClick={() => setDevelopmentFinderOpen(true)}
        >
          <span className="setup-plugin-development-add-icon">
            <Plus className="size-5" />
          </span>
          <span>
            <strong>
              {registeringDevelopment ? '正在登记源码…' : '添加新源码'}
            </strong>
            <small>选择包含 alx.json 的本地插件目录</small>
          </span>
        </button>
      )}
      {developerMode &&
        (!sidebarLayout || pluginView === 'development') &&
        developmentItems.length > 0 && (
          <section
            className="setup-plugin-development-list"
            aria-label="已登记源码"
          >
            {developmentItems.map(session => {
              const developmentStatus = session.busy
                ? `正在${session.state === 'starting' ? '启动' : session.state === 'stopping' ? '停止' : '构建'}`
                : session.state === 'running'
                  ? '运行中'
                  : session.state === 'failed'
                    ? '操作失败'
                    : '未启动'
              const developmentState = session.busy ? 'busy' : session.state

              return (
                <article
                  key={session.id}
                  className="setup-plugin-development-card"
                  data-state={developmentState}
                >
                  <div className="setup-plugin-development-card-main">
                    <span
                      className="setup-plugin-development-card-icon"
                      aria-hidden="true"
                    >
                      <Code2 className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="setup-plugin-development-card-title">
                        <strong>{session.name}</strong>
                        <span className="setup-plugin-development-badge">
                          源码开发
                        </span>
                        <span
                          className="setup-plugin-development-state"
                          data-state={developmentState}
                        >
                          <span aria-hidden="true" />
                          {developmentStatus}
                        </span>
                      </div>
                      <code
                        className="setup-plugin-development-source"
                        title={session.source}
                      >
                        <Folder
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{session.source}</span>
                      </code>
                      {session.privileges?.length ||
                      session.services?.length ? (
                        <div className="setup-plugin-development-meta">
                          {session.privileges?.length ? (
                            <span
                              title={`权限：${session.privileges.join('、')}`}
                            >
                              <Shield className="size-3.5" aria-hidden="true" />
                              {session.privileges.join('、')}
                            </span>
                          ) : null}
                          {session.services?.length ? (
                            <span
                              title={session.services
                                .map(
                                  service =>
                                    `${service.id}${service.port ? `:${service.port}` : ''}${service.running ? '（运行中）' : ''}`
                                )
                                .join('、')}
                            >
                              <Network
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              {session.services
                                .map(
                                  service =>
                                    `${service.id}${service.port ? `:${service.port}` : ''}${service.running ? '（运行中）' : ''}`
                                )
                                .join('、')}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      {session.lastError && (
                        <p
                          className="setup-plugin-development-error"
                          title={session.lastError}
                        >
                          {session.lastError}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="setup-plugin-development-actions">
                    {session.running && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onOpen(session.id)}
                      >
                        打开
                      </Button>
                    )}
                    {session.buildAvailable && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={runningDevelopment || session.busy}
                        onClick={() =>
                          void runDevelopmentAction(session, 'build')
                        }
                      >
                        构建
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={runningDevelopment || session.busy}
                      onClick={() =>
                        void runDevelopmentAction(
                          session,
                          session.running ? 'restart' : 'start'
                        )
                      }
                    >
                      {session.running ? '重启' : '启动开发'}
                    </Button>
                    {session.running && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={runningDevelopment || session.busy}
                        onClick={() =>
                          void runDevelopmentAction(session, 'stop')
                        }
                      >
                        停止
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void showDevelopmentLogs(session)}
                    >
                      日志
                    </Button>
                    <Button
                      className="setup-plugin-development-remove"
                      variant="secondary"
                      size="sm"
                      disabled={
                        removingDevelopment ||
                        runningDevelopment ||
                        session.busy
                      }
                      onClick={() => void removeDevelopmentSession(session)}
                    >
                      移除
                    </Button>
                  </div>
                </article>
              )
            })}
          </section>
        )}
      {/* 插件列表 */}
      {!isDevelopmentView && (!sidebarLayout || pluginView === 'mine') && (
        <section className="grid gap-1.5">
          <PluginUploadDropzone
            label="拖入或点击上传"
            hint="安装包须包含 alx.json，支持 .zip、.tar.gz、.tgz。"
            busy={uploadingPluginArchive}
            onFile={file => void uploadPluginArchive(file)}
          />
          {pluginUploadError && (
            <small className="rounded-md border border-amber-200 bg-amber-50 p-2 text-[11px] leading-4 text-amber-800">
              {pluginUploadError}
            </small>
          )}
        </section>
      )}
      {!isDevelopmentView &&
        (visiblePlugins.length ? (
          <div className="grid gap-2">
            {visiblePlugins.map(plugin => {
              const isOnline = Boolean(plugin.online)
              const isMarketInstalled =
                isOnline && installedSystemPluginIDs.has(plugin.id)
              const isEnabled = Boolean(plugin.enabled)
              const isManagedRelease =
                plugin.installMode === 'managed-release' ||
                Boolean(plugin.installedTag)
              const isLegacyLocal = plugin.installMode === 'legacy-local'
              const isLegacyMigrated =
                plugin.installOrigin === 'legacy-migration'
              const isDevelopment = Boolean(plugin.developmentSource)
              const hasPanel = Boolean(plugin.web)
              const canOpen = isEnabled && hasPanel
              return (
                <article
                  key={plugin.id}
                  className="system-feature-row group relative flex items-center gap-3.5"
                >
                  {/* 图标 */}
                  <div
                    className={cn(
                      'relative flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors',
                      isEnabled
                        ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                    )}
                  >
                    {setupPluginIcon(plugin.navigation.icon)}
                    {isOnline && (
                      <span
                        className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-white bg-emerald-400 dark:border-slate-900"
                        title="在线目录"
                      />
                    )}
                  </div>

                  {/* 信息 */}
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      if (isOnline) {
                        return
                      }
                      if (canOpen) {
                        onOpen(plugin.id)
                      }
                    }}
                    disabled={!canOpen}
                  >
                    <div className="flex items-center gap-2">
                      <strong className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {plugin.name}
                      </strong>
                      {isMarketInstalled && (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                          已安装
                        </span>
                      )}
                      {plugin.description && (
                        <span className="setup-plugin-description hidden truncate text-xs text-slate-400 sm:inline dark:text-slate-500">
                          · {plugin.description}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 dark:text-slate-500 [&_svg]:shrink-0">
                      <span className="min-w-0 break-all font-mono">
                        {isOnline
                          ? plugin.version || '安装时选择版本'
                          : (plugin.installedTag ?? `v${plugin.version}`)}
                      </span>
                      <span className="hidden size-0.5 rounded-full bg-slate-300 sm:block dark:bg-slate-600" />
                      {isOnline ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <Globe className="size-3" />
                          在线目录
                        </span>
                      ) : isDevelopment ? (
                        <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400">
                          <Code2 className="size-3" />
                          源码开发中
                        </span>
                      ) : isManagedRelease && !isEnabled ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Circle className="size-3" />
                          已下载，等待启动
                        </span>
                      ) : isLegacyLocal ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Circle className="size-3" />
                          {isLegacyMigrated
                            ? '旧版已迁移，待兼容启动'
                            : '旧版安装，兼容待迁移'}
                        </span>
                      ) : isEnabled ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="size-3" />
                          已启用
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Circle className="size-3" />
                          已停用
                        </span>
                      )}
                      {!hasPanel && !isOnline && (
                        <>
                          <span className="hidden size-0.5 rounded-full bg-slate-300 sm:block dark:bg-slate-600" />
                          <span className="whitespace-nowrap text-slate-400 dark:text-slate-500">
                            无界面
                          </span>
                        </>
                      )}
                    </div>
                    {!isOnline && plugin.source && (
                      <div
                        className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500"
                        title={plugin.source}
                      >
                        <Folder className="size-3 shrink-0" />
                        <span className="shrink-0">本机目录</span>
                        <code className="min-w-0 truncate font-mono text-[11px]">
                          {plugin.source}
                        </code>
                      </div>
                    )}
                  </button>

                  {/* 操作 */}
                  {isOnline ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={installing}
                      onClick={() => void install(plugin)}
                      className="system-feature-actions h-7 shrink-0 rounded-md px-3 text-xs font-medium"
                    >
                      {installing ? (
                        <>
                          <span className="mr-1.5 inline-block size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          安装中
                        </>
                      ) : (
                        '下载'
                      )}
                    </Button>
                  ) : isDevelopment ? (
                    <div className="system-feature-actions flex shrink-0 gap-1.5">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onOpen(plugin.id)}
                        className="h-7 rounded-md px-2.5 text-xs font-medium"
                      >
                        打开
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={runningDevelopment}
                        onClick={() => {
                          const session = developmentItems.find(
                            item => item.id === plugin.id
                          )
                          if (session)
                            void runDevelopmentAction(session, 'stop')
                        }}
                        className="h-7 rounded-md px-2.5 text-xs font-medium"
                      >
                        停止开发
                      </Button>
                    </div>
                  ) : isLegacyLocal && !isLegacyMigrated ? (
                    <div className="system-feature-actions flex shrink-0 gap-1.5">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={migrating}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `将 ${plugin.name} 复制到工作区管理目录，原目录不会删除。继续吗？`
                            )
                          )
                            return
                          void migratePlugin({ pluginID: plugin.id })
                        }}
                        className="h-7 rounded-md px-2.5 text-xs font-medium"
                      >
                        {migrating ? '迁移中…' : '迁移到工作区'}
                      </Button>
                    </div>
                  ) : isManagedRelease ? (
                    <div className="system-feature-actions flex shrink-0 gap-1.5">
                      {!isEnabled ? (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isLoading}
                          onClick={() => void toggle(plugin)}
                          className="h-7 rounded-md px-2.5 text-xs font-medium"
                        >
                          启动
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isLoading}
                          onClick={() => void toggle(plugin)}
                          className="h-7 rounded-md px-2.5 text-xs font-medium"
                        >
                          停止
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void manageVersions(plugin)}
                        className="h-7 rounded-md px-2.5 text-xs font-medium"
                      >
                        切换版本
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={uninstalling}
                        onClick={() => void uninstall(plugin)}
                        className={cn(
                          'h-7 rounded-md px-2.5 text-xs font-medium',
                          'border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-red-800 dark:hover:bg-red-900/20 dark:hover:text-red-400'
                        )}
                      >
                        {uninstalling ? '卸载中…' : '卸载'}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant={isEnabled ? 'secondary' : 'primary'}
                      size="sm"
                      disabled={isLoading}
                      onClick={() => void toggle(plugin)}
                      className="system-feature-actions h-7 shrink-0 rounded-md px-2.5 text-xs font-medium"
                    >
                      {isEnabled ? '停止' : '启动'}
                    </Button>
                  )}
                </article>
              )
            })}
          </div>
        ) : (pluginView === 'market' && (marketLoading || marketFetching)) ||
          (pluginView === 'mine' && pluginsLoading) ? (
          <EmptyState
            icon={
              <Loader2 className="size-6 animate-spin text-slate-400 dark:text-slate-500" />
            }
            title={
              pluginView === 'market'
                ? '正在加载插件市场…'
                : '正在加载插件列表…'
            }
          />
        ) : (
          /* 空状态 */
          <EmptyState
            icon={
              <Package className="size-6 text-slate-400 dark:text-slate-500" />
            }
            title={
              !sidebarLayout
                ? '暂未发现插件'
                : pluginView === 'market'
                  ? '市场暂未提供插件'
                  : '还没有已下载的插件'
            }
            description={
              !sidebarLayout
                ? '暂无本地插件'
                : pluginView === 'market'
                  ? '稍后再试，或检查网络连接。'
                  : '前往市场下载插件后会显示在这里。'
            }
          />
        ))}
      {isDevelopmentView &&
        developmentItems.length === 0 &&
        (isDevelopmentLoading || isDevelopmentFetching ? (
          <EmptyState
            icon={
              <Loader2 className="size-6 animate-spin text-slate-400 dark:text-slate-500" />
            }
            title="正在加载已登记的源码…"
          />
        ) : (
          <EmptyState
            icon={
              <Code2 className="size-6 text-slate-400 dark:text-slate-500" />
            }
            title="还没有已登记的源码"
          />
        ))}

      {/* 消息提示 */}
      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-brand-200/50 bg-brand-50/80 px-4 py-2.5 text-sm text-brand-700 dark:border-brand-800/30 dark:bg-brand-900/20 dark:text-brand-300">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {installTarget && (
        <Modal
          open
          onClose={() => setInstallTarget(null)}
          ariaLabel={`下载${installTarget.name}`}
        >
          <div className="modal-surface grid w-full max-w-md gap-3">
            <header>
              <strong className="text-base">下载“{installTarget.name}”</strong>
            </header>
            <label className="grid gap-1 text-xs font-semibold text-slate-500">
              版本
              {releasesFetching && releaseOptions.length === 0 ? (
                <span className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-2 text-sm font-normal text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  <Loader2 className="size-3.5 animate-spin" />
                  正在加载可用版本…
                </span>
              ) : (
                <NativeSelect
                  className="rounded-md border border-slate-200 bg-white px-2 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  value={selectedVersion}
                  onChange={event => {
                    const next = event.target.value
                    const release = releaseOptions.find(
                      item => item.tag === next
                    )
                    setSelectedVersion(next)
                    setSelectedAsset(
                      release?.assets.find(
                        asset =>
                          asset.compatible &&
                          /\.(zip|tar\.gz|tgz)$/i.test(asset.name)
                      )?.name ?? ''
                    )
                  }}
                >
                  {releaseOptions.map(item => (
                    <option key={item.tag} value={item.tag}>
                      {item.name || item.tag} ({item.tag})
                    </option>
                  ))}
                </NativeSelect>
              )}
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-500">
              当前系统安装包
              <NativeSelect
                className="rounded-md border border-slate-200 bg-white px-2 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                value={selectedAsset}
                onChange={event => setSelectedAsset(event.target.value)}
              >
                <option value="">请选择安装包</option>
                {archiveAssets.map(asset => (
                  <option key={asset.name} value={asset.name}>
                    {asset.name}{' '}
                    {asset.size
                      ? `(${(asset.size / 1024 / 1024).toFixed(1)} MB)`
                      : ''}
                  </option>
                ))}
              </NativeSelect>
            </label>
            {archiveAssets.length === 0 && !releasesFetching && (
              <p className="m-0 text-xs text-amber-600">
                该版本没有可用的 zip / tar.gz 插件包。
              </p>
            )}
            {installing && (
              <DownloadProgress
                label={`正在下载 ${installTarget.name}`}
                detail="正在从选定 Release 下载、解包并校验插件；请保持此窗口打开。"
              />
            )}
            <footer className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setInstallTarget(null)}
              >
                取消
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={installing || !selectedAsset}
                onClick={() => void confirmInstall()}
              >
                {installing ? '下载中…' : '下载'}
              </Button>
            </footer>
          </div>
        </Modal>
      )}
      <DirectoryPicker
        open={developmentFinderOpen}
        multiple={false}
        priority
        onClose={() => setDevelopmentFinderOpen(false)}
        onSelect={paths => void registerDevelopmentPath(paths)}
      />
      {developmentLogTarget && (
        <Modal
          open
          onClose={() => {
            setDevelopmentLogTarget(null)
            setDevelopmentLog('')
          }}
          ariaLabel={`${developmentLogTarget.name}开发日志`}
        >
          <div className="modal-surface grid w-full max-w-2xl gap-3">
            <header>
              <strong className="block text-base text-slate-900 dark:text-slate-100">
                {developmentLogTarget.name} · 开发日志
              </strong>
              <code className="mt-1 block break-all text-xs text-slate-500">
                {developmentLogTarget.source}
              </code>
            </header>
            <pre className="max-h-[min(70vh,36rem)] overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] leading-5 text-slate-100">
              {developmentLog || '暂无日志。'}
            </pre>
            <footer className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDevelopmentLogTarget(null)
                  setDevelopmentLog('')
                }}
              >
                关闭
              </Button>
            </footer>
          </div>
        </Modal>
      )}
      {versionTarget && (
        <Modal
          open
          onClose={() => setVersionTarget(null)}
          ariaLabel={`${versionTarget.name}版本管理`}
        >
          <div className="modal-surface grid max-h-[min(80vh,48rem)] w-full max-w-lg min-w-0 gap-3 overflow-y-auto">
            <header className="min-w-0">
              <strong className="block break-words text-base text-slate-900 dark:text-slate-100">
                {versionTarget.name} · 版本管理
              </strong>
              <p className="m-0 mt-1 text-xs text-slate-500">
                缓存{' '}
                {cacheSummary
                  ? `${(cacheSummary.bytes / 1024 / 1024).toFixed(1)} MB / ${(cacheSummary.limit / 1024 / 1024).toFixed(0)} MB`
                  : '读取中…'}
              </p>
              {cacheSummary && cacheSummary.bytes > cacheSummary.limit && (
                <p className="m-0 mt-1 text-xs text-amber-600">
                  缓存已超过上限，建议立即清理。
                </p>
              )}
            </header>
            <div className="grid gap-2">
              {versionsFetching && versionItems.length === 0 ? (
                <p className="m-0 flex items-center gap-1.5 text-xs text-slate-500">
                  <Loader2 className="size-3 animate-spin" />
                  正在加载版本列表…
                </p>
              ) : versionItems.length ? (
                versionItems.map(item => (
                  <div
                    key={`${item.tag}:${item.asset}`}
                    className="flex min-w-0 flex-col gap-2 rounded-lg border border-slate-200 px-3 py-2 sm:flex-row sm:items-center dark:border-slate-700"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-slate-800 dark:text-slate-100">
                        <span className="break-all font-mono">{item.tag}</span>
                        {item.active && (
                          <span className="text-xs text-emerald-600">
                            当前活动
                          </span>
                        )}
                      </div>
                      <div className="break-all text-xs leading-4 text-slate-400">
                        {item.cached
                          ? `${item.asset} · ${(item.size / 1024 / 1024).toFixed(1)} MB`
                          : '当前版本未进入缓存'}
                      </div>
                      {item.cached && (
                        <div
                          className="break-all text-[11px] leading-4 text-slate-400"
                          title={`SHA-256: ${item.archiveSha256 ?? ''}\n指纹: ${item.fingerprint ?? ''}`}
                        >
                          SHA-256 {item.archiveSha256 ?? '未知'} · 指纹{' '}
                          {item.fingerprint ?? '未知'}
                          {item.lastUsedAt
                            ? ` · 最近使用 ${new Date(item.lastUsedAt).toLocaleString()}`
                            : ''}
                        </div>
                      )}
                    </div>
                    {!item.active && item.cached && (
                      <div className="flex shrink-0 gap-1.5 self-end sm:self-auto">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={switching}
                          onClick={() => void switchCachedVersion(item)}
                        >
                          切换
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void removeCachedVersion(item)}
                        >
                          删除
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="m-0 text-xs text-slate-500">暂无已缓存版本。</p>
              )}
            </div>
            <p className="m-0 text-xs leading-5 text-amber-600">
              切换版本会替换当前插件文件；插件自身管理的外部进程需要先停止。
            </p>
            <footer className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void install(versionTarget)}
              >
                下载其他 Release
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={cleaningCache}
                onClick={() =>
                  void cleanupCache().then(() => refreshVersions())
                }
              >
                清理缓存
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setVersionTarget(null)}
              >
                关闭
              </Button>
            </footer>
          </div>
        </Modal>
      )}
    </section>
  )
}
