import { configSaved } from '../../hooks/useInspection'
import { invalidate } from '../../store/queryClient'
import { writeDashboardNavigation } from '../../lib/dashboardNavigation'
import { directoryName } from '../../lib/directoryName'
import { operationErrorMessage } from '../../lib/operationErrorMessage'
import { setDraft, setRobotConfig } from '../../store/workspaceStore'
import {
  type Section,
  type GitHTTPSAuthorization,
  type GitCloneAttempt
} from '../../components/dashboardProjectUtils'
import { useWorkbenchSession } from '../workbench/useWorkbenchSession'
import { useWorkbenchTools } from '../workbench/useWorkbenchTools'
import { useRobotActions } from './useRobotActions'
import { needsGitHTTPSAuthorization } from '../workbench/workbenchHelpers'

export function useRobotOperations(
  {
    root,
    setBusy,
    readRobotFile,
    writeRobotFile,
    startRobotTask,
    writePackageConfig,
    saveRobotLogin,
    setDirectoryPickerOpen,
    robotListReady,
    changeRobotList,
    guideActive,
    location,
    buildMode,
    configEditor,
    navigate,
    setInvalidDirectory,
    markUserNavigation,
    setPage,
    setSection,
    gitDestination,
    setCloneProgress,
    setCloneStatus,
    setGitCloneOpen,
    refetchPackages,
    setPendingProjectRemoval,
    pendingProjectRemoval,
    setMobilePanel
  }: Pick<
    ReturnType<typeof useWorkbenchSession>,
    | 'root'
    | 'setBusy'
    | 'readRobotFile'
    | 'writeRobotFile'
    | 'startRobotTask'
    | 'writePackageConfig'
    | 'saveRobotLogin'
    | 'setDirectoryPickerOpen'
    | 'robotListReady'
    | 'changeRobotList'
    | 'guideActive'
    | 'location'
    | 'buildMode'
    | 'configEditor'
    | 'navigate'
    | 'setInvalidDirectory'
    | 'markUserNavigation'
    | 'setPage'
    | 'setSection'
    | 'gitDestination'
    | 'setCloneProgress'
    | 'setCloneStatus'
    | 'setGitCloneOpen'
    | 'refetchPackages'
    | 'setPendingProjectRemoval'
    | 'pendingProjectRemoval'
    | 'setMobilePanel'
  >,
  {
    showOperationNotice,
    queueConfigSave,
    showTaskNotice,
    waitForRobotTask,
    refreshConfigDraft
  }: Pick<
    ReturnType<typeof useRobotActions>,
    | 'showOperationNotice'
    | 'queueConfigSave'
    | 'showTaskNotice'
    | 'waitForRobotTask'
    | 'refreshConfigDraft'
  >,
  {
    closeTemporaryContentPage
  }: Pick<ReturnType<typeof useWorkbenchTools>, 'closeTemporaryContentPage'>
) {
  async function api(
    method: string,
    data: Record<string, string>
  ): Promise<boolean> {
    if (!root) {
      showOperationNotice('请先在左侧添加机器人目录。', 'warning')
      return false
    }
    let taskId = ''
    setBusy(true)
    try {
      if (method === 'GET') {
        const result = await readRobotFile({
          root: data.root,
          file: data.file
        }).unwrap()
        setDraft({
          key: `${data.root}:${data.file}`,
          content: result.output ?? ''
        })
        return true
      }
      if (method === 'PUT') {
        const write = () =>
          writeRobotFile({
            root: data.root,
            file: data.file,
            content: data.content
          }).unwrap()
        const result =
          data.file === 'alemon.config.yaml'
            ? await queueConfigSave(data.root, write)
            : await write()
        if (data.file === 'alemon.config.yaml')
          setRobotConfig({ root: data.root, content: data.content })
        showOperationNotice(result.output ?? '已保存。', 'success')
        return true
      }
      const task = await startRobotTask(data).unwrap()
      taskId = task.id
      if (task.status === 'failed' || task.status === 'cancelled')
        throw new Error(task.error || task.output || '操作未完成。')
      if (data.action === 'dev' || data.action === 'app') {
        showTaskNotice(
          taskId,
          data.root,
          data.action === 'dev' ? '开发运行已启动' : '前台运行已启动',
          'success'
        )
        return true
      }
      if (
        task.status === 'running' &&
        ['dev-stop', 'app-stop', 'pm2-process-stop'].includes(data.action)
      ) {
        showTaskNotice(taskId, data.root, '已请求停止，正在等待进程退出')
        return true
      }
      if (task.status === 'running')
        showTaskNotice(taskId, data.root, '正在执行')
      const current =
        task.status === 'running' ? await waitForRobotTask(taskId) : task
      invalidate([{ type: 'Runtime', id: root }])
      if (
        [
          'install-package',
          'uninstall-package',
          'install-connection',
          'uninstall-connection',
          'install-module',
          'uninstall-module',
          'remove-local-package',
          'replace-local-package',
          'safe-update-backpack-plugins',
          'rollback-backpack-plugin',
          'sync-local-package-release',
          'force-sync-local-package-release',
          'stash-sync-local-package-release',
          'restore-local-package-stash',
          'drop-local-package-stash',
          'enable-backpack-workspace',
          'disable-backpack-workspace'
        ].includes(data.action)
      ) {
        // The task mutation invalidates when it starts, which is still too
        // early for a download. Invalidate once it has actually finished so
        // the backpack updates without a page reload.
        invalidate([
          { type: 'LocalPackages', id: root },
          { type: 'PackageManifest', id: root },
          { type: 'RobotFile', id: `${root}:package.json` },
          // Installing/uninstalling a connection package changes whether
          // its alemon.config.yaml section can be parsed, so drop any
          // cached PackageConfig for this root.
          { type: 'PackageConfig', id: root },
          { type: 'PackageConfig', id: `${root}:${data.package ?? ''}` }
        ])
      }
      if (current.status === 'failed' || current.status === 'cancelled')
        throw new Error(current.error || current.output || '操作失败。')
      const pluginChange = ['safe-update-backpack-plugins', 'rollback-backpack-plugin'].includes(data.action)
      const skipped = pluginChange && current.output?.includes('跳过')
      showTaskNotice(
        taskId,
        data.root,
        skipped ? '有插件已跳过，查看任务记录' : '操作完成',
        skipped ? 'warning' : 'success'
      )
      if (skipped) return false
      return true
    } catch (reason) {
      if (taskId) showTaskNotice(taskId, data.root, '操作未完成', 'error')
      else
        showOperationNotice(
          operationErrorMessage(reason, '操作未完成。'),
          'error'
        )
      return false
    } finally {
      setBusy(false)
    }
  }

  async function savePackageConfig(
    packageName: string,
    values: Record<string, unknown>
  ): Promise<boolean> {
    if (!root) return false
    try {
      await queueConfigSave(root, () =>
        writePackageConfig({
          root,
          package: packageName,
          values
        }).unwrap()
      )
      configSaved(root)
      await refreshConfigDraft()
      return true
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '配置未保存，请检查所选机器人目录。'),
        'error',
        '配置未保存'
      )
      return false
    }
  }

  async function saveRuntimeLogin(
    login: string,
    packageName = ''
  ): Promise<boolean> {
    if (!root) return false
    try {
      await queueConfigSave(root, () =>
        saveRobotLogin({
          root,
          login: login.trim(),
          package: packageName
        }).unwrap()
      )
      configSaved(root)
      await refreshConfigDraft()
      return true
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '登录连接设置未保存。'),
        'error',
        '登录连接未保存'
      )
      return false
    }
  }

  async function setMasterAuthorization(
    userID: string,
    currentlyAuthorized: boolean
  ) {
    if (!root) return
    try {
      const result = await queueConfigSave(root, async () => {
        const response = await fetch('/api/v1/robot/master', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            root,
            userId: userID,
            enabled: !currentlyAuthorized
          })
        })
        const result = (await response.json()) as {
          content?: string
          error?: string
          output?: string
        }
        if (!response.ok) throw new Error(result.error || '主人权限更新失败。')
        return result
      })
      setRobotConfig({ root, content: result.content ?? '' })
      showOperationNotice(
        result.output ||
          (currentlyAuthorized ? '已取消主人授权。' : '已授权为主人。'),
        'success'
      )
    } catch (reason) {
      showOperationNotice(
        operationErrorMessage(reason, '主人权限更新失败。'),
        'error',
        '主人权限未更新'
      )
    }
  }

  async function chooseDirectories() {
    setDirectoryPickerOpen(true)
  }
  async function addSelectedDirectories(paths: string[]) {
    if (!paths.length || !robotListReady) return
    const checks = await Promise.all(
      paths.map(async path => {
        try {
          const response = await fetch(
            `/api/v1/robot/validate?${new URLSearchParams({ root: path })}`
          )
          const data = (await response.json()) as { valid?: boolean }
          return { path, valid: response.ok && data.valid === true }
        } catch {
          return { path, valid: false }
        }
      })
    )
    const validPaths = checks.filter(item => item.valid).map(item => item.path)
    const invalid = checks.find(item => !item.valid)?.path
    if (validPaths.length) {
      const saved = await changeRobotList({
        action: 'add',
        projects: validPaths.map(path => ({
          id: path,
          path,
          name: directoryName(path)
        }))
      })
      if (!saved) {
        setDirectoryPickerOpen(false)
        return
      }
      const active = saved.projects.find(
        item => item.id === saved.activeProjectID
      )
      if (active) {
        const search = writeDashboardNavigation(
          guideActive ? '' : location.search,
          {
            root: active.path,
            page: 'robot',
            section: 'runtime',
            buildMode,
            configEditor,
            dshOpen: false
          }
        )
        navigate({
          pathname: guideActive ? '/dashboard/robot' : location.pathname,
          search,
          hash: location.hash
        })
      }
    }
    setDirectoryPickerOpen(false)
    if (invalid) {
      setInvalidDirectory(invalid)
      return
    }
    markUserNavigation()
    setPage('robot')
    // A newly added robot should open on its operational overview. Configuration
    // remains an explicit destination from the robot navigation.
    setSection('runtime')
  }
  async function cloneRobotRepository(
    repository: string,
    branch: string,
    name: string,
    mirror: string,
    depth: number,
    authorization?: GitHTTPSAuthorization
  ): Promise<GitCloneAttempt> {
    if (!gitDestination) return 'failed'
    setBusy(true)
    setCloneProgress(0)
    setCloneStatus('正在启动 Git…')
    try {
      const response = await fetch('/api/v1/robot/git-clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: gitDestination,
          repository,
          branch,
          name,
          mirror,
          depth,
          authorization
        })
      })
      const data = (await response.json()) as {
        id?: string
        output?: string
        error?: string
      }
      if (!response.ok || !data.id)
        throw new Error(data.error || '克隆仓库失败。')
      const cloneTaskID = data.id
      setCloneStatus(data.output || '正在连接远程仓库…')
      const task = await waitForRobotTask(cloneTaskID, {
        onTask: current => {
          setCloneProgress(current.progress ?? 10)
          setCloneStatus(current.output || '正在克隆仓库…')
        }
      })
      const targetPath = task.path
      if (!targetPath) throw new Error('克隆完成，但无法识别机器人目录。')
      showOperationNotice(task.output || '仓库已克隆。', 'success')
      setGitCloneOpen(false)
      await addSelectedDirectories([targetPath])
      return 'completed'
    } catch (reason) {
      const message = operationErrorMessage(
        reason,
        '克隆仓库失败，请检查 Git 地址和网络。'
      )
      if (needsGitHTTPSAuthorization(message)) return 'authorization-required'
      showOperationNotice(message, 'error', '克隆仓库失败')
      return 'failed'
    } finally {
      setBusy(false)
      setCloneProgress(0)
      setCloneStatus('正在准备克隆…')
    }
  }

  async function cloneBackpackPackage(
    repository: string,
    branch: string,
    name: string,
    mirror: string,
    depth: number,
    authorization?: GitHTTPSAuthorization
  ): Promise<GitCloneAttempt> {
    if (!root) return 'failed'
    setBusy(true)
    setCloneProgress(0)
    setCloneStatus('正在启动 Git…')
    try {
      const response = await fetch('/api/v1/robot/packages/git-clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          root,
          repository,
          branch,
          name,
          mirror,
          depth,
          authorization
        })
      })
      const data = (await response.json()) as {
        id?: string
        output?: string
        error?: string
      }
      if (!response.ok || !data.id)
        throw new Error(data.error || '克隆插件包失败。')
      setCloneStatus(data.output || '正在连接远程仓库…')
      const task = await waitForRobotTask(data.id, {
        onTask: current => {
          setCloneProgress(current.progress ?? 10)
          setCloneStatus(current.output || '正在克隆插件包…')
        }
      })
      await refetchPackages()
      showOperationNotice(task.output || '插件包已克隆到背包。', 'success')
      setGitCloneOpen(false)
      return 'completed'
    } catch (reason) {
      const message = operationErrorMessage(
        reason,
        '克隆插件包失败，请检查 Git 地址和网络。'
      )
      if (needsGitHTTPSAuthorization(message)) return 'authorization-required'
      showOperationNotice(message, 'error', '克隆插件包失败')
      return 'failed'
    } finally {
      setBusy(false)
      setCloneProgress(0)
      setCloneStatus('正在准备克隆…')
    }
  }

  function removeProject(id: string) {
    setPendingProjectRemoval(id)
  }

  const pinProject = (id: string) => {
    void changeRobotList({ action: 'pin', id })
  }

  const reorderProject = (sourceID: string, targetID: string) => {
    void changeRobotList({
      action: 'reorder',
      id: sourceID,
      targetId: targetID
    })
  }

  function confirmRemoveProject() {
    if (!pendingProjectRemoval) return
    void changeRobotList({ action: 'remove', id: pendingProjectRemoval })
    setPendingProjectRemoval(null)
  }

  function openSection(nextSection: Section) {
    setMobilePanel(null)
    markUserNavigation()
    closeTemporaryContentPage()
    setSection(nextSection)
    if (nextSection === 'npmrc' || nextSection === 'env')
      void api('GET', {
        root,
        file: nextSection === 'npmrc' ? '.npmrc' : '.env'
      })
  }
  return {
    api,
    savePackageConfig,
    saveRuntimeLogin,
    removeProject,
    chooseDirectories,
    openSection,
    confirmRemoveProject,
    addSelectedDirectories,
    cloneBackpackPackage,
    cloneRobotRepository,
    pinProject,
    reorderProject,
    setMasterAuthorization
  } as const
}
