import { queryEndpoint, mutationEndpoint } from '../queryClient'
import {
  type SetupPlugin,
  type SetupPluginDevelopment,
  type SetupPluginRelease,
  type SetupPluginVersion,
  type SetupPluginCacheSummary,
  type PluginDownloadCacheSummary
} from './contracts'

export const setupPluginsEndpoint = /* @__PURE__ */ queryEndpoint<
  SetupPlugin[],
  void
>('setupPlugins', {
  query: () => 'setup/plugins',
  providesTags: ['SetupPlugins']
})
export const useSetupPluginsQuery = setupPluginsEndpoint.useRead

export const setupPluginMarketEndpoint = /* @__PURE__ */ queryEndpoint<
  SetupPlugin[],
  void
>('setupPluginMarket', {
  staleTime: 300000,
  query: () => 'setup/plugins/market',
  providesTags: ['SetupPlugins']
})
export const useSetupPluginMarketQuery = setupPluginMarketEndpoint.useRead
export const useLazySetupPluginMarketQuery = setupPluginMarketEndpoint.useLazy

export const setupPluginReleasesEndpoint = /* @__PURE__ */ queryEndpoint<
  SetupPluginRelease[],
  string
>('setupPluginReleases', {
  query: pluginID => `setup/plugins/releases/${encodeURIComponent(pluginID)}`
})
export const useSetupPluginReleasesQuery = setupPluginReleasesEndpoint.useRead
export const useLazySetupPluginReleasesQuery =
  setupPluginReleasesEndpoint.useLazy

export const setupPluginVersionsEndpoint = /* @__PURE__ */ queryEndpoint<
  SetupPluginVersion[],
  string
>('setupPluginVersions', {
  query: pluginID => `setup/plugins/${encodeURIComponent(pluginID)}/versions`,
  providesTags: ['SetupPlugins']
})
export const useSetupPluginVersionsQuery = setupPluginVersionsEndpoint.useRead
export const useLazySetupPluginVersionsQuery =
  setupPluginVersionsEndpoint.useLazy

export const setupPluginCacheEndpoint = /* @__PURE__ */ queryEndpoint<
  SetupPluginCacheSummary,
  void
>('setupPluginCache', {
  query: () => 'setup/plugins/cache',
  providesTags: ['SetupPlugins']
})
export const useSetupPluginCacheQuery = setupPluginCacheEndpoint.useRead

export const pluginDownloadCacheEndpoint = /* @__PURE__ */ queryEndpoint<
  PluginDownloadCacheSummary,
  void
>('pluginDownloadCache', {
  query: () => 'system/plugin-download-cache',
  providesTags: ['SetupPlugins']
})
export const usePluginDownloadCacheQuery = pluginDownloadCacheEndpoint.useRead

export const setSetupPluginEnabledEndpoint = /* @__PURE__ */ mutationEndpoint<
  { id: string; enabled: boolean },
  { pluginID: string; enabled: boolean }
>('setSetupPluginEnabled', {
  query: ({ pluginID, ...body }) => ({
    url: `setup/plugins/${encodeURIComponent(pluginID)}/enabled`,
    method: 'POST',
    body
  }),
  invalidatesTags: ['SetupPlugins']
})
export const useSetSetupPluginEnabledMutation =
  setSetupPluginEnabledEndpoint.useWrite

export const installSetupPluginEndpoint = /* @__PURE__ */ mutationEndpoint<
  { id: string; downloaded: boolean; enabled: boolean },
  { pluginID: string; version: string; assetName: string }
>('installSetupPlugin', {
  query: ({ pluginID, ...body }) => ({
    url: `setup/plugins/${encodeURIComponent(pluginID)}/install`,
    method: 'POST',
    body
  }),
  invalidatesTags: ['SetupPlugins']
})
export const useInstallSetupPluginMutation = installSetupPluginEndpoint.useWrite

export const uninstallSetupPluginEndpoint = /* @__PURE__ */ mutationEndpoint<
  { id: string; uninstalled: boolean },
  { pluginID: string }
>('uninstallSetupPlugin', {
  query: ({ pluginID }) => ({
    url: `setup/plugins/${encodeURIComponent(pluginID)}/uninstall`,
    method: 'POST',
    body: { confirm: true }
  }),
  invalidatesTags: ['SetupPlugins']
})
export const useUninstallSetupPluginMutation =
  uninstallSetupPluginEndpoint.useWrite

export const switchSetupPluginVersionEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    { id: string; tag?: string; switched: boolean },
    { pluginID: string; version: string; assetName: string }
  >('switchSetupPluginVersion', {
    query: ({ pluginID, ...body }) => ({
      url: `setup/plugins/${encodeURIComponent(pluginID)}/switch`,
      method: 'POST',
      body
    }),
    invalidatesTags: ['SetupPlugins']
  })
export const useSwitchSetupPluginVersionMutation =
  switchSetupPluginVersionEndpoint.useWrite

export const migrateSetupPluginEndpoint = /* @__PURE__ */ mutationEndpoint<
  { id: string; migrated: boolean; source?: string },
  { pluginID: string }
>('migrateSetupPlugin', {
  query: ({ pluginID }) => ({
    url: `setup/plugins/${encodeURIComponent(pluginID)}/migrate`,
    method: 'POST',
    body: { confirm: true }
  }),
  invalidatesTags: ['SetupPlugins']
})
export const useMigrateSetupPluginMutation = migrateSetupPluginEndpoint.useWrite

export const deleteSetupPluginVersionEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    { id: string; tag: string; deleted: boolean },
    { pluginID: string; tag: string }
  >('deleteSetupPluginVersion', {
    query: ({ pluginID, tag }) => ({
      url: `setup/plugins/${encodeURIComponent(pluginID)}/versions/${encodeURIComponent(tag)}`,
      method: 'DELETE'
    }),
    invalidatesTags: ['SetupPlugins']
  })
export const useDeleteSetupPluginVersionMutation =
  deleteSetupPluginVersionEndpoint.useWrite

export const cleanupSetupPluginCacheEndpoint = /* @__PURE__ */ mutationEndpoint<
  SetupPluginCacheSummary,
  void
>('cleanupSetupPluginCache', {
  query: () => ({ url: 'setup/plugins/cache', method: 'POST' }),
  invalidatesTags: ['SetupPlugins']
})
export const useCleanupSetupPluginCacheMutation =
  cleanupSetupPluginCacheEndpoint.useWrite

export const clearPluginDownloadCacheEndpoint =
  /* @__PURE__ */ mutationEndpoint<PluginDownloadCacheSummary, void>(
    'clearPluginDownloadCache',
    {
      query: () => ({ url: 'system/plugin-download-cache', method: 'DELETE' }),
      invalidatesTags: ['SetupPlugins']
    }
  )
export const useClearPluginDownloadCacheMutation =
  clearPluginDownloadCacheEndpoint.useWrite

export const setupPluginDevelopmentEndpoint = /* @__PURE__ */ queryEndpoint<
  { items: SetupPluginDevelopment[] },
  void
>('setupPluginDevelopment', {
  query: () => 'setup/plugins/development',
  providesTags: ['SetupPlugins']
})
export const useSetupPluginDevelopmentQuery =
  setupPluginDevelopmentEndpoint.useRead

export const registerSetupPluginDevelopmentEndpoint =
  /* @__PURE__ */ mutationEndpoint<SetupPluginDevelopment, { path: string }>(
    'registerSetupPluginDevelopment',
    {
      query: body => ({
        url: 'setup/plugins/development',
        method: 'POST',
        body
      }),
      invalidatesTags: ['SetupPlugins']
    }
  )
export const useRegisterSetupPluginDevelopmentMutation =
  registerSetupPluginDevelopmentEndpoint.useWrite

export const runSetupPluginDevelopmentEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    SetupPluginDevelopment,
    {
      pluginID: string
      action: 'build' | 'start' | 'stop' | 'restart'
      confirm?: boolean
    }
  >('runSetupPluginDevelopment', {
    query: ({ pluginID, action, confirm = false }) => ({
      url: `setup/plugins/development/${encodeURIComponent(pluginID)}/${action}`,
      method: 'POST',
      body: { confirm }
    }),
    invalidatesTags: ['SetupPlugins']
  })
export const useRunSetupPluginDevelopmentMutation =
  runSetupPluginDevelopmentEndpoint.useWrite

export const removeSetupPluginDevelopmentEndpoint =
  /* @__PURE__ */ mutationEndpoint<{ id: string; removed: boolean }, string>(
    'removeSetupPluginDevelopment',
    {
      query: pluginID => ({
        url: `setup/plugins/development/${encodeURIComponent(pluginID)}/remove`,
        method: 'DELETE'
      }),
      invalidatesTags: ['SetupPlugins']
    }
  )
export const useRemoveSetupPluginDevelopmentMutation =
  removeSetupPluginDevelopmentEndpoint.useWrite

export const setupPluginDevelopmentLogsEndpoint = /* @__PURE__ */ queryEndpoint<
  { output: string },
  string
>('setupPluginDevelopmentLogs', {
  query: pluginID =>
    `setup/plugins/development/${encodeURIComponent(pluginID)}/logs`
})
export const useLazySetupPluginDevelopmentLogsQuery =
  setupPluginDevelopmentLogsEndpoint.useLazy

export const uploadSetupPluginArchiveEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    { id: string; name: string; version: string; enabled: boolean },
    File
  >('uploadSetupPluginArchive', {
    query: file => {
      const form = new FormData()
      form.append('file', file)
      return { url: 'setup/plugins/upload', method: 'POST', body: form }
    },
    invalidatesTags: ['SetupPlugins']
  })
export const useUploadSetupPluginArchiveMutation =
  uploadSetupPluginArchiveEndpoint.useWrite
