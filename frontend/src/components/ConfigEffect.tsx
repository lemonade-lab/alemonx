import type { useInspection } from '../hooks/useInspection'

const labels: Record<string, string> = {
  login: '登录连接',
  platform: '平台',
  serverPort: '应用端口',
  port: '运行端口',
  autoPort: '端口漂移',
  input: '应用入口'
}
export function ConfigEffect({
  state
}: {
  state: ReturnType<typeof useInspection>
}) {
  return (
    <div
      role="status"
      className="grid gap-1 rounded-md border border-(--theme-border-default) px-3 py-2 text-xs leading-5"
    >
      {!state
        ? '核对配置中…'
        : state.configState === 'read'
          ? '框架已读取配置'
          : state.configState === 'pending'
            ? '配置与文件不一致，等待读取'
            : '未获取配置读取状态'}
      {!!state?.restartKeys?.length && (
        <strong className="text-amber-700 dark:text-amber-300">
          {state.restartKeys.map(key => labels[key] ?? key).join('、')}{' '}
          已修改，重启后按新配置启动
        </strong>
      )}
    </div>
  )
}
