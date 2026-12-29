import { useWorkbench } from '../../store/guideStore'
import { RefreshButton } from '../RefreshButton'
import type { RootState } from '../../store/guideStore'
import { useDataCatalogQuery } from '../../store/dataApi'
import { RedisBrowser } from './RedisBrowser'
import { RedisServicePanel } from './RedisServicePanel'

export function RedisWorkspace() {
  const tab = useWorkbench((state: RootState) => state.dataPreferences.tab)
  const service = tab === 'redis-service'
  const catalog = useDataCatalogQuery()
  return (
    <div className="grid min-w-0 gap-4">
      {/* 保持浏览器挂载，切换服务面板时不丢失尚未保存的编辑内容。 */}
      <div
        hidden={service}
        role="group"
        aria-label={
          tab === 'redis-workbench' ? 'Redis 命令工作台' : 'Redis 键浏览'
        }
      >
        {!catalog.data && catalog.isLoading ? (
          <p role="status">正在读取本地连接…</p>
        ) : !catalog.data && catalog.isError ? (
          <div role="alert">
            无法读取连接，可能缺少管理权限。
            <RefreshButton
              label="重试"
              onClick={() => void catalog.refetch()}
            />
          </div>
        ) : (
          <>
            {catalog.isError && (
              <div role="alert" className="text-xs">
                连接信息刷新失败，已保留编辑内容。
                <RefreshButton
                  label="重新读取连接"
                  onClick={() => void catalog.refetch()}
                />
              </div>
            )}
            <RedisBrowser
              defaultAddress={catalog.data?.redisAddress ?? ''}
              workbench={tab === 'redis-workbench'}
            />
          </>
        )}
      </div>
      {service && <RedisServicePanel />}
    </div>
  )
}
