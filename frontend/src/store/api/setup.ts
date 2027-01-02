import { queryEndpoint, mutationEndpoint } from '../queryClient'

export const dshUpdateEndpoint = /* @__PURE__ */ queryEndpoint<
  { latest: string; available: boolean },
  void
>('dshUpdate', {
  query: () => 'dsh/update',
  keepUnusedDataFor: 0
})
export const useLazyDshUpdateQuery = dshUpdateEndpoint.useLazy

export const dshWebStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  {
    onDemand?: boolean
    ready: boolean
    message?: string
    version: string
    external: boolean
    node?: string
    credential: string
  },
  void
>('dshWebStatus', {
  query: () => 'dsh/status',
  keepUnusedDataFor: 0
})
export const useDshWebStatusQuery = dshWebStatusEndpoint.useRead

export const openDSHWebEndpoint = /* @__PURE__ */ mutationEndpoint<
  { url: string },
  string
>('openDSHWeb', {
  query: root => ({
    url: !root ? 'dsh/runtimes/~agent/web' : `dsh/runtimes/${btoa(unescape(encodeURIComponent(root)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '')}/web`,
    method: 'POST'
  })
})
export const useOpenDSHWebMutation = openDSHWebEndpoint.useWrite

export const goalsEndpoint = /* @__PURE__ */ queryEndpoint<unknown[], void>(
  'goals',
  { staleTime: 300000, query: () => 'goals' }
)
export const useGoalsQuery = goalsEndpoint.useRead

export const workspaceEndpoint = /* @__PURE__ */ queryEndpoint<
  {
    name: string
    root: string
    templates: string
    bots: string
    packages: string
    refreshable: {
      templates: boolean
      packages: Record<string, boolean>
    }
  },
  void
>('workspace', { query: () => 'workspace' })
export const useWorkspaceQuery = workspaceEndpoint.useRead

export const environmentReportEndpoint = /* @__PURE__ */ queryEndpoint<
  Record<string, unknown>,
  { goalId: string; variant: string }
>('environmentReport', {
  query: body => ({ url: 'checks', method: 'POST', body }),
  providesTags: (_result, _error, arg) => [
    { type: 'EnvironmentReport', id: `${arg.goalId}:${arg.variant}` }
  ]
})
export const useLazyEnvironmentReportQuery = environmentReportEndpoint.useLazy

export const releasesEndpoint = /* @__PURE__ */ queryEndpoint<
  unknown[],
  string | { app: string; refresh?: boolean; currentPlatform?: boolean }
>('releases', {
  staleTime: 300000,
  query: input => {
    const { app, refresh, currentPlatform } =
      typeof input === 'string' ? { app: input } : input
    const query = new URLSearchParams({ app })
    if (refresh) query.set('refresh', '1')
    if (currentPlatform) query.set('platform', 'current')
    return `releases?${query}`
  }
})
export const useReleasesQuery = releasesEndpoint.useRead

export const setupUpdateEndpoint = /* @__PURE__ */ queryEndpoint<
  {
    current: string
    latest?: string
    available: boolean
    releaseUrl?: string
    downloadUrl?: string
    assetName?: string
    integrityError?: string
    platformMatched: boolean
    integrityReady: boolean
    downloadReady: boolean
  },
  { refresh?: boolean } | void
>('setupUpdate', {
  query: input => (input?.refresh ? 'update?refresh=1' : 'update'),
  providesTags: ['SetupUpdate']
})
export const useLazySetupUpdateQuery = setupUpdateEndpoint.useLazy
