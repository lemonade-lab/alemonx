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
        ? '正在核对已保存的配置…'
        : state.configState === 'read'
          ? '框架已读取当前文件。插件是否热更新取决于插件自身。'
          : state.configState === 'pending'
            ? '文件与框架当前配置不一致，等待重新读取。'
            : '未获取框架读取状态。保存仅确认写入文件，启动参数下次启动时加载。'}
      {!!state?.restartKeys?.length && (
        <strong className="text-amber-700 dark:text-amber-300">
          {state.restartKeys.map(key => labels[key] ?? key).join('、')}{' '}
          与启动时不同，重启后按新配置启动。工作台不会自动重启。
        </strong>
      )}
    </div>
  )
}
