import { queryEndpoint, mutationEndpoint } from '../queryClient'
import {
  type RobotResult,
  type RobotTask,
  type GitActionInput,
  type GitWorkspace,
  type GitDiff
} from './contracts'

export const gitStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  Record<string, unknown>,
  string
>('gitStatus', {
  staleTime: 15000,
  query: root => `publish/git/status?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [{ type: 'GitStatus', id: root }]
})
export const useGitStatusQuery = gitStatusEndpoint.useRead

export const gitWorkspaceEndpoint = /* @__PURE__ */ queryEndpoint<
  GitWorkspace,
  {
    root: string
    view: 'commit' | 'history' | 'tag' | 'branch' | 'remote'
    remote?: string
    offset?: number
  }
>('gitWorkspace', {
  staleTime: 15000,
  query: ({ root, view, remote, offset }) =>
    `robot/git?${new URLSearchParams({ root, view, ...(remote ? { remote } : {}), ...(offset ? { offset: String(offset) } : {}) })}`,
  providesTags: (_result, _error, arg) => [{ type: 'GitStatus', id: arg.root }]
})
export const useGitWorkspaceQuery = gitWorkspaceEndpoint.useRead

export const npmStatusEndpoint = /* @__PURE__ */ queryEndpoint<
  Record<string, unknown>,
  string
>('npmStatus', {
  query: root => `publish/npm/status?${new URLSearchParams({ root })}`,
  providesTags: (_result, _error, root) => [{ type: 'NpmStatus', id: root }]
})
export const useNpmStatusQuery = npmStatusEndpoint.useRead

export const npmPackEndpoint = /* @__PURE__ */ queryEndpoint<
  Record<string, unknown>,
  { root: string; commit?: string }
>('npmPack', {
  query: ({ root, commit }) =>
    `publish/npm/pack?${new URLSearchParams(commit ? { root, commit } : { root })}`
})
export const useLazyNpmPackQuery = npmPackEndpoint.useLazy

export const robotOperationEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  Record<string, string>
>('robotOperation', {
  query: body => ({ url: 'robot', method: 'POST', body }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'GitStatus', id: body.root },
    { type: 'NpmStatus', id: body.root },
    { type: 'LocalPackages', id: body.root }
  ]
})
export const useRobotOperationMutation = robotOperationEndpoint.useWrite

export const gitWorkspaceActionEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  GitActionInput
>('gitWorkspaceAction', {
  query: body => ({ url: 'robot/git', method: 'POST', body }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'GitStatus', id: body.root }
  ]
})
export const useGitWorkspaceActionMutation = gitWorkspaceActionEndpoint.useWrite

export const gitCommitEndpoint = /* @__PURE__ */ queryEndpoint<
  RobotResult,
  { root: string; sha: string }
>('gitCommit', {
  query: ({ root, sha }) =>
    `robot/git/commit?${new URLSearchParams({ root, sha })}`,
  providesTags: (_result, _error, arg) => [{ type: 'GitStatus', id: arg.root }]
})
export const useGitCommitQuery = gitCommitEndpoint.useRead

export const gitDiffEndpoint = /* @__PURE__ */ queryEndpoint<
  GitDiff,
  { root: string; path: string; view?: 'staged' | 'unstaged' | 'all' }
>('gitDiff', {
  query: ({ root, path, view }) =>
    `robot/git/diff?${new URLSearchParams({ root, path, ...(view ? { view } : {}) })}`,
  providesTags: (_result, _error, arg) => [{ type: 'GitStatus', id: arg.root }]
})
export const useGitDiffQuery = gitDiffEndpoint.useRead

export const startRobotTaskEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotTask,
  Record<string, string>
>('startRobotTask', {
  query: body => ({ url: 'robot/tasks', method: 'POST', body }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'GitStatus', id: body.root },
    { type: 'NpmStatus', id: body.root },
    { type: 'Runtime', id: body.root },
    'OperationTasks'
  ]
})
export const useStartRobotTaskMutation = startRobotTaskEndpoint.useWrite

export const writeRobotFileEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; file: string; content: string; expectedRevision?: string }
>('writeRobotFile', {
  query: body => ({ url: 'robot', method: 'PUT', body }),
  invalidatesTags: (_result, _error, body) => {
    const tags: (
      { type: 'RobotFile'; id: string } | { type: 'PackageConfig'; id?: string }
    )[] = [{ type: 'RobotFile', id: `${body.root}:${body.file}` }]
    // Saving alemon.config.yaml changes every structured config view
    // (current project config, connection package config, start dialog),
    // so drop all cached PackageConfig entries along with the file tag.
    if (body.file === 'alemon.config.yaml') tags.push({ type: 'PackageConfig' })
    return tags
  }
})
export const useWriteRobotFileMutation = writeRobotFileEndpoint.useWrite

export const writePackageConfigEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; package: string; values: Record<string, unknown> }
>('writePackageConfig', {
  query: body => ({ url: 'robot/package-config', method: 'PUT', body }),
  invalidatesTags: (_result, _error, body) => [
    // The whole file changed, so every structured view (current project,
    // connection package, start dialog) must re-parse it.
    { type: 'PackageConfig' },
    { type: 'RobotFile', id: `${body.root}:alemon.config.yaml` }
  ]
})
export const useWritePackageConfigMutation = writePackageConfigEndpoint.useWrite

export const saveRobotLoginEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  { root: string; login: string; package?: string }
>('saveRobotLogin', {
  query: body => ({ url: 'robot/login', method: 'POST', body }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'RobotFile', id: `${body.root}:alemon.config.yaml` },
    { type: 'PackageConfig' }
  ]
})
export const useSaveRobotLoginMutation = saveRobotLoginEndpoint.useWrite

export const initializeGitEndpoint = /* @__PURE__ */ mutationEndpoint<
  RobotResult,
  {
    root: string
    authorName: string
    authorEmail: string
    repository: string
    message: string
  }
>('initializeGit', {
  query: body => ({ url: 'robot/git-init', method: 'POST', body }),
  invalidatesTags: (_result, _error, body) => [
    { type: 'GitStatus', id: body.root }
  ]
})
export const useInitializeGitMutation = initializeGitEndpoint.useWrite
