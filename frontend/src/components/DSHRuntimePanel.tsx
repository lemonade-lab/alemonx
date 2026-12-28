import { useStoreState } from '../store/guideStore'
import { Terminal, PackageOpen } from 'lucide-react'
import {
  useDshWebStatusQuery,
  useLazyDshUpdateQuery
} from '../store/workspaceApi'
import { Button } from './Button'
import { RefreshButton } from './RefreshButton'
import { SettingsCard, SettingsPage } from './SettingsCard'
import { bridge } from './nativeWindow'
import { DesktopUpdatePanel } from './DesktopUpdatePanel'
import { SetupUpdateButton } from './SetupUpdateButton'

export function DSHRuntimePanel() {
  const { data, isFetching, isError, refetch } = useDshWebStatusQuery(
    undefined,
    { refetchOnMountOrArgChange: true }
  )
  const [showUpdates, setShowUpdates] = useStoreState(false)
  const [check, update] = useLazyDshUpdateQuery()
  return (
    <SettingsPage
      title="DSH 管理"
      description="DeepSeek Harness 为机器人工作区提供对话、模型和插件设置。"
    >
      <SettingsCard
        icon={<Terminal />}
        title="运行环境"
        actions={
          <RefreshButton
            label="重新检测 DSH"
            busy={isFetching}
            onClick={() => void refetch()}
          />
        }
      >
        {isFetching && <p role="status">正在检测运行环境…</p>}
        {isError && <p role="alert">检测失败，请重新检测。</p>}
        {data && (
          <>
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
              {[
                ['内置版本', data.version],
                [
                  '程序状态',
                  data.ready
                    ? data.external
                      ? '外部程序可用'
                      : '内置程序可用'
                    : '不可用'
                ],
                ['Node.js', data.node || '未检测到']
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="mb-1 text-xs text-(--theme-text-muted)">
                    {label}
                  </dt>
                  <dd className="m-0 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            {data.message && <p role="alert">{data.message}</p>}
            <p className="mt-3 text-xs leading-5 text-(--theme-text-muted)">
              内置版需要 Node.js 24.22.3 以上的 24.x 或 ≥ 26.13.1。
              {data.credential === 'docker-secret'
                ? '已指定 Docker Secret 路径。'
                : data.credential === 'keyring'
                  ? '凭据由系统钥匙串管理。'
                  : '未指定 Docker Secret，模型凭据可在 DSH 设置中配置。'}
            </p>
          </>
        )}
      </SettingsCard>
      <SettingsCard
        icon={<PackageOpen />}
        title="版本更新"
        description="检查 npm 最新版。内置 DSH 随工作台更新，包含配套的工作区和审批插件。"
        actions={
          <Button
            loading={update.isFetching}
            loadingLabel="检查中…"
            onClick={() => void check()}
          >
            检查 DSH 更新
          </Button>
        }
      >
        {update.isError ? (
          <p role="alert">无法获取 npm 版本，请检查网络后重试。</p>
        ) : (
          update.data && (
            <p role="status" className="text-sm">
              npm 最新版 {update.data.latest} ·{' '}
              {update.data.available
                ? '有新版，需等待包含该版本的工作台发布。'
                : '内置版本已是最新。'}
            </p>
          )
        )}
        {data?.external ? (
          <p>当前使用 ALX_DSH_BIN 指定的外部程序，请通过原安装渠道更新。</p>
        ) : (
          <details
            className="mt-3 text-sm"
            onToggle={event => setShowUpdates(event.currentTarget.open)}
          >
            <summary className="cursor-pointer font-medium">
              管理工作台更新
            </summary>
            <p className="my-2 text-xs text-(--theme-text-muted)">
              更新会替换整个工作台并重启服务。Docker
              部署建议更新镜像并保留工作区挂载。
            </p>
            {showUpdates &&
              (bridge ? (
                <DesktopUpdatePanel />
              ) : (
                <SetupUpdateButton embedded />
              ))}
          </details>
        )}
      </SettingsCard>
    </SettingsPage>
  )
}
