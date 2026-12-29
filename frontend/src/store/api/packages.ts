import { queryEndpoint, mutationEndpoint } from '../queryClient'
import {
  type RobotResult,
  type PackageFact,
  type MarketResource,
  type CatalogGroup,
  type CatalogVersions,
  type PackageConfig,
  type LocalPackages,
  type LocalPackageVersions,
  type LocalPackageStatus,
  type LocalPackageChange,
  type LocalPackageStash,
  type RobotChatRecordSummary,
  type RobotChatSnapshot,
  type GitDiff,
  type PackageManifest
} from './contracts'

export const catalogEndpoint = /* @__PURE__ */ queryEndpoint<
  CatalogGroup[],
  'apps' | 'environment' | 'modules'
>('catalog', {
  staleTime: 300000,
  query: kind => `catalog?kind=${kind}`,
  providesTags: (_result, _error, kind) => [{ type: 'Catalog', id: kind }]
})
export const useCatalogQuery = catalogEndpoint.useRead

export const resourceOptionsEndpoint = /* @__PURE__ */ queryEndpoint<
  { data: MarketResource[] },
  string
>('resourceOptions', {
  staleTime: 60000,
  query: type => `catalog/options?${new URLSearchParams({ type })}`,
  providesTags: ['Catalog'],
  keepUnusedDataFor: 60
})
export const useResourceOptionsQuery = resourceOptionsEndpoint.useRead

export const packageInventoryEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: PackageFact[] },
  string
>('packageInventory', {
  query: root => `robot/package-inventory?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [
    { type: 'LocalPackages', id: root },
    { type: 'Runtime', id: root },
    { type: 'PackageConfig', id: root }
  ]
})
export const usePackageInventoryQuery = packageInventoryEndpoint.useRead

export const marketResourcesEndpoint = /* @__PURE__ */ queryEndpoint<
  { data: MarketResource[]; total: number; page: number; pageSize: number },
  { type: string; subtype?: string; q: string; page: number }
>('marketResources', {
  staleTime: 300000,
  query: params =>
    `catalog/resources?${new URLSearchParams({ type: params.type, ...(params.subtype ? { subtype: params.subtype } : {}), q: params.q, page: String(params.page), pageSize: '20' })}`,
  providesTags: ['Catalog']
})
export const useMarketResourcesQuery = marketResourcesEndpoint.useRead

export const marketResourceEndpoint = /* @__PURE__ */ queryEndpoint<
  { data: MarketResource },
  string
>('marketResource', {
  staleTime: 300000,
  query: id => `catalog/resource?${new URLSearchParams({ id })}`,
  providesTags: ['Catalog']
})
export const useMarketResourceQuery = marketResourceEndpoint.useRead

export const catalogVersionsEndpoint = /* @__PURE__ */ queryEndpoint<
  CatalogVersions,
  string
>('catalogVersions', {
  query: packageName =>
    `catalog/versions?${new URLSearchParams({ package: packageName })}`,
  keepUnusedDataFor: 5 * 60
})
export const useCatalogVersionsQuery = catalogVersionsEndpoint.useRead

export const packageConfigEndpoint = /* @__PURE__ */ queryEndpoint<
  PackageConfig,
  { root: string; package: string }
>('packageConfig', {
  query: ({ root, package: packageName }) =>
    `robot/package-config?${new URLSearchParams({ root, package: packageName })}`,
  providesTags: (_result, _error, arg) => [
    { type: 'PackageConfig', id: `${arg.root}:${arg.package}` }
  ]
})
export const usePackageConfigQuery = packageConfigEndpoint.useRead
export const useLazyPackageConfigQuery = packageConfigEndpoint.useLazy

export const packageConfigsEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: PackageConfig[] },
  string
>('packageConfigs', {
  query: root => `robot/package-configs?${new URLSearchParams({ root })}`,
  providesTags: ['PackageConfig']
})
export const usePackageConfigsQuery = packageConfigsEndpoint.useRead

export const localPackagesEndpoint = /* @__PURE__ */ queryEndpoint<
  LocalPackages,
  string
>('localPackages', {
  query: root => `robot/packages?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [{ type: 'LocalPackages', id: root }]
})
export const useLocalPackagesQuery = localPackagesEndpoint.useRead

export const installRobotPackageFolderEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    LocalPackages['items'][number],
    { root: string; files: Array<{ path: string; file: File }> }
  >('installRobotPackageFolder', {
    query: ({ root, files }) => {
      const body = new FormData()
      files.forEach(item => body.append(`files:${item.path}`, item.file))
      return {
        url: `robot/packages/folder?${new URLSearchParams({ root })}`,
        method: 'POST',
        body
      }
    },
    invalidatesTags: (_result, _error, arg) => [
      { type: 'LocalPackages', id: arg.root }
    ]
  })
export const useInstallRobotPackageFolderMutation =
  installRobotPackageFolderEndpoint.useWrite

export const uploadRobotPackageEndpoint = /* @__PURE__ */ mutationEndpoint<
  LocalPackages['items'][number],
  { root: string; file: File }
>('uploadRobotPackage', {
  query: ({ root, file }) => {
    const form = new FormData()
    form.append('root', root)
    form.append('file', file)
    return { url: 'robot/packages/upload', method: 'POST', body: form }
  },
  invalidatesTags: (_result, _error, arg) => [
    { type: 'LocalPackages', id: arg.root }
  ]
})
export const useUploadRobotPackageMutation = uploadRobotPackageEndpoint.useWrite

export const robotChatHistoryEndpoint = /* @__PURE__ */ queryEndpoint<
  { snapshot: RobotChatSnapshot | null },
  string
>('robotChatHistory', {
  query: root => `robot/chat/history?${new URLSearchParams({ root })}`
})
export const useRobotChatHistoryQuery = robotChatHistoryEndpoint.useRead
export const useLazyRobotChatHistoryQuery = robotChatHistoryEndpoint.useLazy

export const saveRobotChatHistoryEndpoint = /* @__PURE__ */ mutationEndpoint<
  { ok: boolean },
  { root: string; snapshot: RobotChatSnapshot }
>('saveRobotChatHistory', {
  query: ({ root, snapshot }) => ({
    url: 'robot/chat/history',
    method: 'POST',
    body: { root, snapshot }
  })
})
export const useSaveRobotChatHistoryMutation =
  saveRobotChatHistoryEndpoint.useWrite

export const robotChatSummaryEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: RobotChatRecordSummary[] },
  void
>('robotChatSummary', {
  query: () => 'robot/chat/summary'
})
export const useRobotChatSummaryQuery = robotChatSummaryEndpoint.useRead

export const clearRobotChatHistoryEndpoint = /* @__PURE__ */ mutationEndpoint<
  { ok: boolean },
  string
>('clearRobotChatHistory', {
  query: root => ({
    url: `robot/chat/history?${new URLSearchParams({ root })}`,
    method: 'DELETE'
  })
})
export const useClearRobotChatHistoryMutation =
  clearRobotChatHistoryEndpoint.useWrite

export const localPackageVersionsEndpoint = /* @__PURE__ */ queryEndpoint<
  LocalPackageVersions,
  { root: string; package: string; page?: number }
>('localPackageVersions', {
  query: ({ root, package: packageName, page = 1 }) =>
    `robot/package-versions?${new URLSearchParams({ root, package: packageName, page: String(page) })}`,
  providesTags: (_result, _error, arg) => [
    { type: 'LocalPackages', id: arg.root }
  ]
})
export const useLocalPackageVersionsQuery = localPackageVersionsEndpoint.useRead
export const useLazyLocalPackageVersionsQuery =
  localPackageVersionsEndpoint.useLazy

export const localPackageReadmeEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotResult,
  { root: string; package: string }
>('localPackageReadme', {
  query: ({ root, package: packageName }) =>
    `robot/package-readme?${new URLSearchParams({ root, package: packageName })}`,
  providesTags: (_result, _error, arg) => [
    { type: 'LocalPackages', id: arg.root }
  ]
})
export const useLocalPackageReadmeQuery = localPackageReadmeEndpoint.useRead

export const localPackageStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  LocalPackageStatus,
  { root: string; package: string }
>('localPackageStatus', {
  query: ({ root, package: packageName }) =>
    `robot/packages/status?${new URLSearchParams({ root, package: packageName })}`,
  providesTags: (_result, _error, arg) => [
    { type: 'LocalPackages', id: arg.root }
  ]
})
export const useLocalPackageStatusQuery = localPackageStatusEndpoint.useRead

export const localPackageStatusesEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: LocalPackageStatus[] },
  string
>('localPackageStatuses', {
  query: root => `robot/packages/status?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [{ type: 'LocalPackages', id: root }]
})
export const useLocalPackageStatusesQuery = localPackageStatusesEndpoint.useRead

export const localPackageChangesEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: LocalPackageChange[] },
  { root: string; package: string }
>('localPackageChanges', {
  query: ({ root, package: packageName }) =>
    `robot/packages/changes?${new URLSearchParams({ root, package: packageName })}`
})
export const useLocalPackageChangesQuery = localPackageChangesEndpoint.useRead

export const localPackageDiffEndpoint = /* @__PURE__ */ queryEndpoint<
  GitDiff,
  { root: string; package: string; path: string }
>('localPackageDiff', {
  query: ({ root, package: packageName, path }) =>
    `robot/packages/diff?${new URLSearchParams({ root, package: packageName, path })}`
})
export const useLocalPackageDiffQuery = localPackageDiffEndpoint.useRead

export const localPackageStashesEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: LocalPackageStash[] },
  { root: string; package: string }
>('localPackageStashes', {
  query: ({ root, package: packageName }) =>
    `robot/packages/stashes?${new URLSearchParams({ root, package: packageName })}`
})
export const useLocalPackageStashesQuery = localPackageStashesEndpoint.useRead

export const packageManifestEndpoint = /* @__PURE__ */ queryEndpoint<
  PackageManifest,
  string
>('packageManifest', {
  query: root => `robot/manifest?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [
    { type: 'PackageManifest', id: root }
  ]
})
export const usePackageManifestQuery = packageManifestEndpoint.useRead
