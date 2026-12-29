import { useWorkbench } from '../../store/guideStore'
import { useNavigationState } from '../../hooks/useNavigationState'
import { useEffect, useMemo, useState } from 'react'
import { operationErrorMessage } from '../../lib/operationErrorMessage'
import {
  useSetSetupPluginEnabledMutation,
  useInstallSetupPluginMutation,
  useMigrateSetupPluginMutation,
  useUninstallSetupPluginMutation,
  useLazySetupPluginReleasesQuery,
  useLazySetupPluginVersionsQuery,
  useSetupPluginCacheQuery,
  usePluginDownloadCacheQuery,
  useSwitchSetupPluginVersionMutation,
  useDeleteSetupPluginVersionMutation,
  useCleanupSetupPluginCacheMutation,
  useClearPluginDownloadCacheMutation,
  useSetupPluginDevelopmentQuery,
  useRegisterSetupPluginDevelopmentMutation,
  useRunSetupPluginDevelopmentMutation,
  useRemoveSetupPluginDevelopmentMutation,
  useLazySetupPluginDevelopmentLogsQuery,
  useUploadSetupPluginArchiveMutation,
  useLazySetupPluginMarketQuery,
  type SetupPlugin,
  type SetupPluginRelease,
  type SetupPluginVersion,
  type SetupPluginDevelopment
} from '../../store/workspaceApi'
import { type RootState } from '../../store/guideStore'

export function usePluginManagement({
  sidebarLayout,
  plugins,
  onRefresh
}: Pick<
  {
    plugins: SetupPlugin[]
    pluginsLoading: boolean
    onOpen: (id: string) => void
    onRefresh: () => void
    sidebarLayout?: boolean
  },
  'sidebarLayout' | 'plugins' | 'onRefresh'
>) {
  const developerMode = useWorkbench(
    (state: RootState) => state.workspace.developerMode
  )
  const [setEnabled, { isLoading }] = useSetSetupPluginEnabledMutation()
  const [installPlugin, { isLoading: installing }] =
    useInstallSetupPluginMutation()
  const [
    loadMarket,
    { data: marketData, isLoading: marketLoading, isFetching: marketFetching }
  ] = useLazySetupPluginMarketQuery()
  const [uninstallPlugin, { isLoading: uninstalling }] =
    useUninstallSetupPluginMutation()
  const [migratePlugin, { isLoading: migrating }] =
    useMigrateSetupPluginMutation()
  const [loadReleases, { isFetching: releasesFetching }] =
    useLazySetupPluginReleasesQuery()
  const [loadVersions, { isFetching: versionsFetching }] =
    useLazySetupPluginVersionsQuery()
  const [switchVersion, { isLoading: switching }] =
    useSwitchSetupPluginVersionMutation()
  const [deleteVersion] = useDeleteSetupPluginVersionMutation()
  const [cleanupCache, { isLoading: cleaningCache }] =
    useCleanupSetupPluginCacheMutation()
  const { data: cacheSummary } = useSetupPluginCacheQuery()
  const { data: downloadCacheSummary, refetch: refetchDownloadCache } =
    usePluginDownloadCacheQuery()
  const [clearDownloadCache, { isLoading: clearingDownloadCache }] =
    useClearPluginDownloadCacheMutation()
  const {
    data: developmentData,
    refetch: refetchDevelopment,
    isLoading: isDevelopmentLoading,
    isFetching: isDevelopmentFetching
  } = useSetupPluginDevelopmentQuery()
  const [registerDevelopment, { isLoading: registeringDevelopment }] =
    useRegisterSetupPluginDevelopmentMutation()
  const [runDevelopment, { isLoading: runningDevelopment }] =
    useRunSetupPluginDevelopmentMutation()
  const [removeDevelopment, { isLoading: removingDevelopment }] =
    useRemoveSetupPluginDevelopmentMutation()
  const [loadDevelopmentLogs] = useLazySetupPluginDevelopmentLogsQuery()
  const [uploadPluginArchiveAction, { isLoading: uploadingPluginArchive }] =
    useUploadSetupPluginArchiveMutation()
  const [pluginUploadError, setPluginUploadError] = useState('')
  const [installTarget, setInstallTarget] = useState<SetupPlugin | null>(
    null
  )
  const [versionTarget, setVersionTarget] = useState<SetupPlugin | null>(
    null
  )
  const [versionItems, setVersionItems] = useState<SetupPluginVersion[]>(
    []
  )
  const [selectedVersion, setSelectedVersion] = useState('')
  const [selectedAsset, setSelectedAsset] = useState('')
  const [releaseOptions, setReleaseOptions] = useState<
    SetupPluginRelease[]
  >([])
  const [message, setMessage] = useState('')
  const [developmentLogTarget, setDevelopmentLogTarget] =
    useState<SetupPluginDevelopment | null>(null)
  const [developmentLog, setDevelopmentLog] = useState('')
  const [developmentFinderOpen, setDevelopmentFinderOpen] = useState(false)
  const [pluginView, setPluginView] = useNavigationState<
    'market' | 'mine' | 'development'
  >('system-plugins.section', [], 'mine', ['market', 'mine', 'development'])
  useEffect(() => {
    if (sidebarLayout && pluginView === 'market') {
      void loadMarket(undefined, true)
    }
  }, [loadMarket, pluginView, sidebarLayout])
  useEffect(() => {
    if (!developerMode && pluginView === 'development') setPluginView('mine')
  }, [developerMode, pluginView, setPluginView])
  const developmentItems = developmentData?.items ?? []
  const installedSystemPluginIDs = useMemo(
    () =>
      new Set(
        plugins
          .filter(plugin => Boolean(plugin.source))
          .map(plugin => plugin.id)
      ),
    [plugins]
  )
  const isDevelopmentView = sidebarLayout && pluginView === 'development'
  const visiblePlugins = !sidebarLayout
    ? plugins
    : pluginView === 'market'
      ? (marketData ?? [])
      : pluginView === 'mine'
        ? plugins.filter(plugin => !plugin.developmentSource)
        : []
  const registerDevelopmentPath = async (paths: string[]) => {
    const path = paths[0]
    if (!path) return
    try {
      await registerDevelopment({ path }).unwrap()
      setDevelopmentLog('')
      setDevelopmentFinderOpen(false)
      await refetchDevelopment()
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '未能登记插件源码目录。'))
    }
  }
  const runDevelopmentAction = async (
    session: SetupPluginDevelopment,
    action: 'build' | 'start' | 'stop' | 'restart'
  ) => {
    if (
      (action === 'start' || action === 'restart') &&
      !window.confirm(
        `将执行“${session.name}”源码目录中 alx.json 声明的本地开发命令，并临时覆盖同 ID 的正式插件。是否继续？`
      )
    )
      return
    try {
      await runDevelopment({
        pluginID: session.id,
        action,
        confirm: action !== 'stop'
      }).unwrap()
      await refetchDevelopment()
      setMessage(
        action === 'stop'
          ? `已停止“${session.name}”源码开发。`
          : `“${session.name}”源码开发已${action === 'build' ? '构建' : '启动'}。`
      )
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '源码开发操作未完成。'))
      await refetchDevelopment()
    }
  }
  const showDevelopmentLogs = async (session: SetupPluginDevelopment) => {
    try {
      const logs = await loadDevelopmentLogs(session.id).unwrap()
      setDevelopmentLogTarget(session)
      setDevelopmentLog(logs.output)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '读取源码开发日志失败。'))
    }
  }
  const removeDevelopmentSession = async (session: SetupPluginDevelopment) => {
    const detail = session.running
      ? '会先停止开发进程并恢复正式插件。'
      : '会移除主应用保存的登记记录。'
    if (
      !window.confirm(
        `移除“${session.name}”开发会话？${detail}不会删除源码目录。`
      )
    )
      return
    try {
      await removeDevelopment(session.id).unwrap()
      if (developmentLogTarget?.id === session.id) {
        setDevelopmentLogTarget(null)
        setDevelopmentLog('')
      }
      await refetchDevelopment()
      setMessage(`已移除“${session.name}”开发会话。源码目录未删除。`)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '移除源码开发会话失败。'))
      await refetchDevelopment()
    }
  }
  const clearDownloads = async () => {
    if (
      !window.confirm(
        '清理系统插件下载缓存？不会删除已安装插件、NapCat、LuckyLillia 或其配置；下次需要时会自动重新下载。'
      )
    )
      return
    try {
      await clearDownloadCache().unwrap()
      await refetchDownloadCache()
      setMessage('已清理系统插件下载缓存。')
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '下载缓存清理失败。'))
    }
  }
  const uploadPluginArchive = async (file: File) => {
    setPluginUploadError('')
    try {
      const installed = await uploadPluginArchiveAction(file).unwrap()
      setMessage(
        `已上传并安装“${installed.name}”。现在可以点击「启动」加载它。`
      )
      onRefresh()
    } catch (reason) {
      setPluginUploadError(operationErrorMessage(reason, '插件上传未完成。'))
    }
  }
  const toggle = async (plugin: SetupPlugin) => {
    try {
      await setEnabled({
        pluginID: plugin.id,
        enabled: !plugin.enabled
      }).unwrap()
      setMessage(
        plugin.enabled ? `已停用“${plugin.name}”。` : `已启动“${plugin.name}”。`
      )
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '插件状态未更新。'))
    }
  }
  const uninstall = async (plugin: SetupPlugin) => {
    if (
      !window.confirm(
        `卸载“${plugin.name}”会删除其本地插件文件。已下载的 Release 缓存会保留，以便以后重新安装，是否继续？`
      )
    )
      return
    try {
      await uninstallPlugin({ pluginID: plugin.id }).unwrap()
      setMessage(`已卸载“${plugin.name}”。你可以随时重新安装。`)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '插件卸载未完成。'))
    }
  }
  const install = async (plugin: SetupPlugin) => {
    setVersionTarget(null)
    setInstallTarget(plugin)
    setReleaseOptions([])
    setSelectedVersion('')
    setSelectedAsset('')
    try {
      const releases = await loadReleases(plugin.id).unwrap()
      setReleaseOptions(releases)
      const first = releases[0]
      setSelectedVersion(first?.tag ?? '')
      setSelectedAsset(
        first?.assets.find(
          asset => asset.compatible && /\.(zip|tar\.gz|tgz)$/i.test(asset.name)
        )?.name ?? ''
      )
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '插件版本读取失败。'))
    }
  }
  const confirmInstall = async () => {
    if (!installTarget || !selectedVersion || !selectedAsset) return
    try {
      await installPlugin({
        pluginID: installTarget.id,
        version: selectedVersion,
        assetName: selectedAsset
      }).unwrap()
      setInstallTarget(null)
      setMessage(`已下载“${installTarget.name}”。现在可以点击「启动」加载它。`)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '插件安装未完成。'))
    }
  }
  const manageVersions = async (plugin: SetupPlugin) => {
    setVersionItems([])
    setVersionTarget(plugin)
    try {
      const versions = await loadVersions(plugin.id).unwrap()
      setVersionItems(versions)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '插件版本读取失败。'))
    }
  }
  const refreshVersions = async () => {
    if (!versionTarget) return
    setVersionItems(await loadVersions(versionTarget.id).unwrap())
  }
  const switchCachedVersion = async (item: SetupPluginVersion) => {
    if (!versionTarget || item.active || !item.cached) return
    if (
      !window.confirm(
        `切换到 ${item.tag} 会替换当前插件文件。插件自身管理的外部进程需要先停止，是否继续？`
      )
    )
      return
    try {
      await switchVersion({
        pluginID: versionTarget.id,
        version: item.tag,
        assetName: item.asset
      }).unwrap()
      await refreshVersions()
      setMessage(`已切换“${versionTarget.name}”到 ${item.tag}。`)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '插件版本切换失败。'))
    }
  }
  const removeCachedVersion = async (item: SetupPluginVersion) => {
    if (!versionTarget || item.active || !item.cached) return
    if (!window.confirm(`确定删除已缓存版本 ${item.tag} 吗？`)) return
    try {
      await deleteVersion({
        pluginID: versionTarget.id,
        tag: item.tag
      }).unwrap()
      await refreshVersions()
      setMessage(`已删除缓存版本 ${item.tag}。`)
    } catch (reason) {
      setMessage(operationErrorMessage(reason, '缓存版本删除失败。'))
    }
  }
  const currentRelease = releaseOptions.find(
    item => item.tag === selectedVersion
  )
  const archiveAssets =
    currentRelease?.assets.filter(
      asset => asset.compatible && /\.(zip|tar\.gz|tgz)$/i.test(asset.name)
    ) ?? []
  return {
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
  } as const
}
