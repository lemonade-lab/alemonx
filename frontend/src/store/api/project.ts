import { queryEndpoint, mutationEndpoint } from '../queryClient'
import { type RobotResult } from './contracts'

export const robotProjectEndpoint = /* @__PURE__ */ queryEndpoint<
  { valid: boolean; path?: string; error?: string },
  string
>('robotProject', {
  query: root => `robot/validate?${new URLSearchParams({ root })}`,
  keepUnusedDataFor: 60
})
export const useLazyRobotProjectQuery = robotProjectEndpoint.useLazy

export const workspaceProjectDirectoryEndpoint = /* @__PURE__ */ queryEndpoint<
  { entries: { name: string; path: string; directory: boolean }[] },
  { root: string; directory: string }
>('workspaceProjectDirectory', {
  query: args => `workspace/project-files?${new URLSearchParams(args)}`,
  providesTags: (_result, _error, { root, directory }) => [
    {
      type: 'WorkspaceProjectDirectory',
      id: JSON.stringify([root, directory])
    }
  ]
})
export const useWorkspaceProjectDirectoryQuery =
  workspaceProjectDirectoryEndpoint.useRead

export const createWorkspaceProjectEntryEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    { name: string; path: string; directory: boolean },
    { root: string; name: string; directory: boolean }
  >('createWorkspaceProjectEntry', {
    query: ({ root, ...body }) => ({
      url: `workspace/project-files?${new URLSearchParams({ root })}`,
      method: 'POST',
      body
    }),
    invalidatesTags: (result, _error, { root }) =>
      result
        ? [
            {
              type: 'WorkspaceProjectDirectory',
              id: JSON.stringify([root, ''])
            },
            { type: 'GitStatus', id: root },
            { type: 'RobotFile', id: `${root}:${result.path}` }
          ]
        : []
  })
export const useCreateWorkspaceProjectEntryMutation =
  createWorkspaceProjectEntryEndpoint.useWrite

export const workspaceProjectFileEndpoint = /* @__PURE__ */ queryEndpoint<
  { content: string; revision: string },
  { root: string; file: string }
>('workspaceProjectFile', {
  query: args => `workspace/project-files?${new URLSearchParams(args)}`,
  keepUnusedDataFor: 0,
  providesTags: (_result, _error, { root, file }) => [
    { type: 'RobotFile', id: `${root}:${file}` }
  ]
})
export const useWorkspaceProjectFileQuery = workspaceProjectFileEndpoint.useRead

export const saveWorkspaceProjectFileEndpoint =
  /* @__PURE__ */ mutationEndpoint<
    { content: string; revision: string },
    { root: string; file: string; content: string; revision: string }
  >('saveWorkspaceProjectFile', {
    query: ({ root, file, ...body }) => ({
      url: `workspace/project-files?${new URLSearchParams({ root, file })}`,
      method: 'PUT',
      body
    }),
    invalidatesTags: (result, _error, { root, file }) =>
      result
        ? [
            { type: 'RobotFile', id: `${root}:${file}` },
            { type: 'GitStatus', id: root },
            ...(file === 'alemon.config.yaml'
              ? [
                  'PackageConfig' as const,
                  {
                    type: 'WorkspaceProjectDirectory' as const,
                    id: JSON.stringify([root, ''])
                  }
                ]
              : []),
            ...(file === 'package.json'
              ? [
                  { type: 'PackageManifest' as const, id: root },
                  { type: 'NpmStatus' as const, id: root }
                ]
              : [])
          ]
        : []
  })
export const useSaveWorkspaceProjectFileMutation =
  saveWorkspaceProjectFileEndpoint.useWrite

export const robotFileEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotResult,
  { root: string; file: string }
>('robotFile', {
  query: ({ root, file }) => `robot?${new URLSearchParams({ root, file })}`,
  providesTags: (_result, _error, arg) => [
    { type: 'RobotFile', id: `${arg.root}:${arg.file}` }
  ]
})
export const useLazyRobotFileQuery = robotFileEndpoint.useLazy
export const useRobotFileQuery = robotFileEndpoint.useRead
