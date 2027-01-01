import { useState } from 'react'
import { Button } from './Button'
import {
  useRuntimeComparisonQuery,
  type ComparisonScope
} from '../store/api/runtime'

const views = [
  ['config', '配置生效'],
  ['conflicts', '指令冲突'],
  ['environment', '前台与 PM2']
] as const

const states: Record<string, string> = {
  aligned: '配置与运行状态一致',
  changed: '发现配置差异',
  invalid: '无法解析配置，请检查配置文件',
  unavailable: '没有可比对的磁盘配置',
  read: '已读取磁盘配置',
  pending: '磁盘配置尚未加载',
  unknown: '无法核实配置'
}

export function RuntimeComparison({ root }: { root: string }) {
  const [view, setView] = useState<ComparisonScope>('config')
  const {
    currentData: data,
    isFetching,
    error,
    refetch
  } = useRuntimeComparisonQuery(
    { root, view },
    { refetchOnMountOrArgChange: true }
  )
  return (
    <section className="grid gap-3 text-sm break-all">
      <div className="flex flex-wrap items-center gap-2">
        {views.map(([key, title]) => (
          <Button
            key={key}
            variant={view === key ? 'secondary' : 'ghost'}
            aria-pressed={view === key}
            onClick={() => setView(key)}
          >
            {title}
          </Button>
        ))}
        <Button
          variant="ghost"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          重新检查
        </Button>
      </div>
      {isFetching && <p role="status">正在检查…</p>}
      {error ? (
        <p role="alert">
          {(error as { data?: { error?: string } }).data?.error ||
            '无法读取当前实例'}
        </p>
      ) : null}
      {!error && data && (
        <>
          {data.state && (
            <strong>
              {states[data.state] || '无法核实配置'}
              {data.legacy ? ' · 旧版摘要' : ''}
            </strong>
          )}
          {data.changes?.map(c => (
            <div
              key={c.key}
              className="flex flex-wrap justify-between gap-2 border-b py-2"
            >
              <code>{c.key}</code>
              <span>{c.advice}</span>
            </div>
          ))}
          {data.conflicts?.length === 0 && <p>未发现同名指令冲突</p>}
          {data.conflicts?.map((row, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-3">
              <strong>{row.trigger}</strong>
              {row.candidates.map((c, k) => (
                <div key={k}>
                  {c.app} · {c.kind} · 完成 {c.completed} 次
                  {c.replied ? ' · 近期已回复' : ''}
                </div>
              ))}
              {row.truncated && <p>仅显示部分插件</p>}
            </div>
          ))}
          {data.notice && <p>{data.notice}</p>}
          {data.previous && (
            <strong>
              {data.differences?.length ? '发现运行环境差异' : '已检查项无差异'}
            </strong>
          )}
          {data.differences?.map(d => (
            <div key={d}>{d}</div>
          ))}
          {data.missing?.map(d => (
            <div key={d}>当前无法解析 · {d}</div>
          ))}
          {[data.current, data.previous].map(
            (s, i) =>
              s && (
                <div
                  key={s.manager}
                  className="grid gap-1 rounded-lg border p-3"
                >
                  <strong>
                    {s.manager === 'pm2' ? 'PM2' : '前台'} ·{' '}
                    {i ? '上次采样' : '当前'} ·{' '}
                    {new Date(s.time).toLocaleString()}
                  </strong>
                  <span>
                    {s.runtime} · {s.executable}
                  </span>
                  <span>工作目录 · {s.cwd}</span>
                  {s.truncated && <p>仅检查前 100 个依赖</p>}
                </div>
              )
          )}
          {data.truncated && <p>仅显示部分结果</p>}
        </>
      )}
    </section>
  )
}
