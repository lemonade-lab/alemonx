import { createRoot } from 'react-dom/client'
import { WorkbenchRouter } from '../../src/lib/router'
import {
  useLocation,
  useNavigate,
  useRouteParams
} from '../../src/hooks/useWorkbenchRoute'
import { useWorkbench, restoreStore } from '../../src/store/guideStore'
import { setDraft } from '../../src/store/workspaceStore'
import { invalidate } from '../../src/store/queryClient'
import { useRobotRuntimeQuery } from '../../src/store/workspaceApi'

export function Runtime({ root }: { root: string }) {
  const { currentData, error } = useRobotRuntimeQuery(root)
  return <output>{error ? '请求失败' : currentData?.name}</output>
}

export function Probe() {
  const location = useLocation()
  const params = useRouteParams()
  const navigate = useNavigate()
  const workspace = useWorkbench(s => s.workspace)
  return (
    <>
      <div>{location.pathname + location.search + location.hash}</div>
      <div>引导步骤 {params?.step}</div>
      <button onClick={() => navigate('/guide/web/step/3')}>引导</button>
      <button
        onClick={() =>
          navigate({
            pathname: '/dashboard/robot',
            search: '?root=%2Fbot%2BA&page=robot&id=001&id=002',
            hash: '#run'
          })
        }
      >
        工作台
      </button>
      <div>{workspace.developerMode ? '开发模式' : '普通模式'}</div>
      <div>{workspace.drafts['/bot:notes.txt']}</div>
      <button
        onClick={() =>
          setDraft({ key: '/bot:.env', content: 'transient-secret' })
        }
      >
        编辑环境
      </button>
      <div>{workspace.drafts['/bot:.env'] ? '已编辑' : '未编辑'}</div>
      <button onClick={() => invalidate([{ type: 'Runtime', id: '/a' }])}>
        刷新甲
      </button>
      <Runtime root="/a" />
      <Runtime root="/a" />
      <Runtime root="/b" />
    </>
  )
}

await restoreStore()
createRoot(document.querySelector('main')!).render(
  <WorkbenchRouter>
    <Probe />
  </WorkbenchRouter>
)
