import { queryEndpoint, mutationEndpoint } from '../queryClient'
import { desktopPlatform } from '../../components/nativeWindow'
import {
  type RobotTask,
  desktopNetworkSaved,
  desktopNetworkTimeout,
  type SystemNetworkStatus,
  type SystemNetworkSettings,
  type SystemNetworkCheck,
  networkConfigBody,
  type DependencySourceStatus,
  type DependencySourceCheck,
  type DependencySourceTask,
  type SystemRedisStatus,
  type SystemCurrentRobot,
  type NVMNodeStatus,
  type BunRuntimeStatus,
  type PythonRuntimeStatus,
  type SystemMcpStatus
} from './contracts'

export const systemMcpEndpoint = /* @__PURE__ */ queryEndpoint<
  SystemMcpStatus,
  void
>('systemMcp', {
  query: () => 'system/mcp',
  providesTags: ['SystemMcp']
})
export const useSystemMcpQuery = systemMcpEndpoint.useRead

export const controlSystemMcpEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemMcpStatus,
  'start' | 'stop'
>('controlSystemMcp', {
  query: action => ({
    url: 'system/mcp',
    method: 'POST',
    body: { action }
  }),
  invalidatesTags: ['SystemMcp']
})
export const useControlSystemMcpMutation = controlSystemMcpEndpoint.useWrite

export const nvmNodeStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  NVMNodeStatus,
  void
>('nvmNodeStatus', {
  query: () => 'system/node/nvm',
  providesTags: ['EnvironmentReport']
})
export const useNvmNodeStatusQuery = nvmNodeStatusEndpoint.useRead

export const manageNVMNodeEndpoint = /* @__PURE__ */ mutationEndpoint<
  { output: string; status: NVMNodeStatus },
  { action: 'install' | 'use'; version: string }
>('manageNVMNode', {
  query: body => ({ url: 'system/node/nvm', method: 'POST', body }),
  invalidatesTags: ['EnvironmentReport']
})
export const useManageNVMNodeMutation = manageNVMNodeEndpoint.useWrite

export const bunRuntimeStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  BunRuntimeStatus,
  void
>('bunRuntimeStatus', {
  query: () => 'system/bun'
})
export const useBunRuntimeStatusQuery = bunRuntimeStatusEndpoint.useRead

export const pythonRuntimeStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  PythonRuntimeStatus,
  void
>('pythonRuntimeStatus', {
  query: () => 'system/python',
  providesTags: ['EnvironmentReport']
})
export const usePythonRuntimeStatusQuery = pythonRuntimeStatusEndpoint.useRead

export const managePythonRuntimeEndpoint = /* @__PURE__ */ mutationEndpoint<
  { output: string; status: PythonRuntimeStatus },
  { action: 'install' | 'use'; version: string }
>('managePythonRuntime', {
  query: body => ({ url: 'system/python', method: 'POST', body }),
  invalidatesTags: ['EnvironmentReport']
})
export const useManagePythonRuntimeMutation =
  managePythonRuntimeEndpoint.useWrite

export const systemNetworkEndpoint = /* @__PURE__ */ queryEndpoint<
  SystemNetworkSettings,
  void
>('systemNetwork', {
  query: () => ({ url: 'system/network', timeout: desktopNetworkTimeout }),
  providesTags: ['SystemNetwork']
})
export const useSystemNetworkQuery = systemNetworkEndpoint.useRead

export const dependencySourcesEndpoint = /* @__PURE__ */ queryEndpoint<
  DependencySourceStatus,
  void
>('dependencySources', {
  query: () => 'system/dependency-sources',
  providesTags: ['DependencySources']
})
export const useDependencySourcesQuery = dependencySourcesEndpoint.useRead

export const dependencySourceTaskEndpoint = /* @__PURE__ */ queryEndpoint<
  DependencySourceTask,
  string
>('dependencySourceTask', {
  query: taskId =>
    `system/dependency-sources?${new URLSearchParams({ taskId })}`
})
export const useDependencySourceTaskQuery = dependencySourceTaskEndpoint.useRead

export const deleteDependencySourceBackupEndpoint =
  /* @__PURE__ */ mutationEndpoint<DependencySourceTask, { id: string }>(
    'deleteDependencySourceBackup',
    {
      query: body => ({
        url: 'system/dependency-sources',
        method: 'POST',
        body: { ...body, action: 'delete-backup' }
      }),
      invalidatesTags: ['DependencySources']
    }
  )
export const useDeleteDependencySourceBackupMutation =
  deleteDependencySourceBackupEndpoint.useWrite

export const removeManagedDependencySourceEndpoint =
  /* @__PURE__ */ mutationEndpoint<DependencySourceTask, void>(
    'removeManagedDependencySource',
    {
      query: () => ({
        url: 'system/dependency-sources',
        method: 'POST',
        body: { action: 'remove-managed-source' }
      }),
      invalidatesTags: ['DependencySources']
    }
  )
export const useRemoveManagedDependencySourceMutation =
  removeManagedDependencySourceEndpoint.useWrite

export const testDependencySourceEndpoint = /* @__PURE__ */ mutationEndpoint<
  DependencySourceCheck,
  { preset: string }
>('testDependencySource', {
  query: body => ({
    url: 'system/dependency-sources',
    method: 'POST',
    body: { ...body, action: 'test' }
  })
})
export const useTestDependencySourceMutation =
  testDependencySourceEndpoint.useWrite

export const systemRedisEndpoint = /* @__PURE__ */ queryEndpoint<
  SystemRedisStatus,
  void
>('systemRedis', {
  query: () => 'system/redis',
  providesTags: ['SystemRedis']
})
export const useSystemRedisQuery = systemRedisEndpoint.useRead

export const controlSystemRedisEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemRedisStatus,
  'start' | 'stop' | 'restart' | 'retry-runtime'
>('controlSystemRedis', {
  query: action => ({
    url: 'system/redis',
    method: 'POST',
    body: { action }
  }),
  invalidatesTags: ['SystemRedis']
})
export const useControlSystemRedisMutation = controlSystemRedisEndpoint.useWrite

export const saveSystemRedisConfigEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemRedisStatus,
  { port: number; autoStart: boolean; disabled: boolean }
>('saveSystemRedisConfig', {
  query: body => ({ url: 'system/redis', method: 'PUT', body }),
  invalidatesTags: ['SystemRedis']
})
export const useSaveSystemRedisConfigMutation =
  saveSystemRedisConfigEndpoint.useWrite

export const saveSystemNetworkEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemNetworkSettings,
  SystemNetworkSettings
>('saveSystemNetwork', {
  query: settings => ({
    url: 'system/network',
    method: 'PUT',
    body: networkConfigBody(settings),
    timeout: desktopNetworkTimeout
  }),
  onSuccess() {
    if (desktopPlatform !== 'mac') return
    window.dispatchEvent(new Event(desktopNetworkSaved))
    const channel = new BroadcastChannel(desktopNetworkSaved)
    channel.postMessage('saved')
    channel.close()
  },
  invalidatesTags: ['SystemNetwork']
})
export const useSaveSystemNetworkMutation = saveSystemNetworkEndpoint.useWrite

export const systemNetworkStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  SystemNetworkStatus,
  string | void
>('systemNetworkStatus', {
  query: task =>
    `system/network?${task ? new URLSearchParams({ task }) : 'view=status'}`,
  providesTags: ['SystemNetwork'],
  keepUnusedDataFor: 0
})
export const useSystemNetworkStatusQuery = systemNetworkStatusEndpoint.useRead

export const detectSystemNetworkEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemNetworkStatus,
  string
>('detectSystemNetwork', {
  query: target => ({
    url: `system/network?${new URLSearchParams({ action: 'detect', target })}`,
    method: 'POST'
  })
})
export const useDetectSystemNetworkMutation =
  detectSystemNetworkEndpoint.useWrite

export const testSystemNetworkMirrorEndpoint = /* @__PURE__ */ mutationEndpoint<
  { ok: boolean; latencyMs: number; message: string },
  { target: string; mirror: string }
>('testSystemNetworkMirror', {
  query: body => ({
    url: 'system/network?action=test-mirror',
    method: 'POST',
    body
  })
})
export const useTestSystemNetworkMirrorMutation =
  testSystemNetworkMirrorEndpoint.useWrite

export const testSystemNetworkEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemNetworkCheck,
  { target: string; settings: SystemNetworkSettings }
>('testSystemNetwork', {
  query: ({ target, settings }) => ({
    url: `system/network?${new URLSearchParams({ target })}`,
    method: 'POST',
    body: networkConfigBody(settings)
  })
})
export const useTestSystemNetworkMutation = testSystemNetworkEndpoint.useWrite

export const setSystemCurrentRobotEndpoint = /* @__PURE__ */ mutationEndpoint<
  SystemCurrentRobot,
  { root: string }
>('setSystemCurrentRobot', {
  query: body => ({ url: 'system/context/robot', method: 'POST', body })
})
export const useSetSystemCurrentRobotMutation =
  setSystemCurrentRobotEndpoint.useWrite

export const startSetupPluginTaskEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotTask,
  {
    pluginID: string
    action: string
    confirm: boolean
    params?: Record<string, string>
  }
>('startSetupPluginTask', {
  query: ({ pluginID, ...body }) => ({
    url: `setup/plugins/${encodeURIComponent(pluginID)}/actions`,
    method: 'POST',
    body
  })
})
export const useStartSetupPluginTaskMutation =
  startSetupPluginTaskEndpoint.useWrite
