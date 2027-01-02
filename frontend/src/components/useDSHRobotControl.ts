import { useEffect, useRef } from 'react'
import { operationErrorMessage } from '../lib/operationErrorMessage'
import {
  useLazyRobotTaskQuery,
  useStartRobotTaskMutation
} from '../store/workspaceApi'

const labels = {
  start: '前台启动',
  dev: '启动开发模式',
  pm2: '后台启动',
  stop: '停止机器人',
  restart: '重启机器人',
  reload: '重载插件'
} as const

type Command = keyof typeof labels

// Only the workbench owns the authenticated task client. Never accept a task
// payload, project path or arbitrary API URL from the Web frame.
export function useDSHRobotControl(
  frame: React.RefObject<HTMLIFrameElement | null>,
  root: string,
  visible: boolean
) {
  const [submit] = useStartRobotTaskMutation()
  const [getTask] = useLazyRobotTaskQuery()
  const locked = useRef(false)
  useEffect(() => {
    if (!root || !visible) return
    let disposed = false
    const receive = async (event: MessageEvent) => {
      const source = frame.current?.contentWindow
      const input = event.data
      if (
        !source ||
        event.source !== source ||
        event.origin !== window.location.origin ||
        input?.type !== 'alx:dsh-control' ||
        input.root !== root ||
        typeof input.command !== 'string' ||
        !Object.prototype.hasOwnProperty.call(labels, input.command) ||
        typeof input.id !== 'string' ||
        typeof input.instance !== 'string'
      )
        return
      const command: Command = input.command
      const pkg = command === 'reload' ? input.package : ''
      const reply = (message: string, done = true, failed = false) =>
        source.postMessage(
          {
            type: 'alx:dsh-control-result',
            id: input.id,
            message,
            done,
            failed
          },
          event.origin
        )
      if (locked.current)
        return reply('正在执行其他操作，请稍后重试', true, true)
      if (
        typeof pkg !== 'string' ||
        /\s/.test(pkg) ||
        pkg.length > 214 ||
        (command === 'reload' && !pkg)
      )
        return reply('插件名称无效', true, true)
      locked.current = true
      try {
        const label = labels[command] + (pkg ? ' ' + pkg : '')
        if (
          !window.confirm(
            label +
              '？\n' +
              root +
              '\n' +
              (command === 'reload'
                ? '仅重载所选插件。'
                : '将改变该项目的运行状态。')
          )
        )
          return reply('已取消操作')
        async function run(action: string, instance: string) {
          if (disposed) throw new Error('工作区已切换，操作中止')
          const task = await submit({
            root,
            action,
            panelAction: 'true',
            panelInstance: instance,
            package: pkg,
            confirm: 'true'
          }).unwrap()
          let current = task
          const launch = ['app', 'dev'].includes(action)
          const until = Date.now() + 90000
          while (current.status === 'running' && !disposed) {
            if (Date.now() >= until)
              throw new Error('任务仍在执行，请刷新检查状态')
            await new Promise(resolve => setTimeout(resolve, 800))
            if (disposed) return
            current = await getTask(task.id, false).unwrap()
            if (launch && current.status === 'running') return
          }
          if (current.status !== 'completed')
            throw new Error(current.error || '操作未完成')
          if (launch)
            throw new Error('启动进程已退出，请检查启动脚本与运行日志')
        }
        const background = input.manager === 'pm2'
        const local = input.kind === 'dev' ? 'dev' : 'app'
        reply(label + '中…', false)
        if (command === 'restart' && !background) {
          await run(local + '-stop', input.instance)
          reply('旧进程已退出，正在启动…', false)
          await run(local, '')
        } else {
          const actions = {
            start: 'app',
            dev: 'dev',
            pm2: 'pm2',
            restart: 'pm2-restart',
            stop: background ? 'pm2-stop-project' : local + '-stop',
            reload: 'plugin-reload'
          }
          await run(actions[command], input.instance)
        }
        reply(
          command === 'reload'
            ? pkg + ' 已重载并就绪'
            : command === 'stop'
              ? '停止任务已完成'
              : '已执行启动命令，正在检查实例…'
        )
      } catch (error) {
        reply(
          operationErrorMessage(error, '操作失败，请刷新重试').slice(0, 360),
          true,
          true
        )
      } finally {
        locked.current = false
      }
    }
    window.addEventListener('message', receive)
    return () => {
      disposed = true
      window.removeEventListener('message', receive)
    }
  }, [frame, root, visible, submit, getTask])
}
