import { transfer, preflight, type Plan } from '../store/robotTransfer'
import { useRef, useState } from 'react'
import { Button } from './Button'
import { Archive } from './icons'
import { queryEndpoint } from '../store/queryClient'

type HistoryPoint = { time: number; listeners: number; schedules: number }
type Usage = { time: number; count: number; errors: number; ms: number }
type Resources = {
  plugins: Array<{
    name: string
    count: number
    ms: number
    errors: number
    points: HistoryPoint[]
    handlers: Usage[]
  }>
  process: Array<{ time: number; rss: number; cpu: number; heap: number }>
  truncated: boolean
}
const resources = queryEndpoint<Resources, { root: string; package: string }>(
  'pluginResources',
  {
    query: args =>
      'robot/diagnostics?' + new URLSearchParams({ ...args, view: 'resources' })
  }
)
type Backup = {
  id: string
  size: number
  reason: string
  created: number
  files: number
  skipped: number
}
function message(e: unknown) {
  return e instanceof Error ? e.message : '操作未完成'
}
export function ImportRobot() {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function load(file: File) {
    const name = window.prompt(
      '仅导入可信迁移包。输入新目录名，导入后不会安装依赖或启动机器人。'
    )
    if (!name?.trim()) return
    setBusy(true)
    try {
      const data = await transfer<{ path: string }>(
        'import',
        { name: name.trim(), confirm: 'true' },
        file
      )
      window.alert('已导入 ' + data.path + '，请检查配置并安装依赖。')
      window.location.reload()
    } catch (e) {
      window.alert(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <input
        type="file"
        hidden
        ref={input}
        accept=".zip"
        onChange={e => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void load(f)
        }}
      />
      <button
        type="button"
        className="inline-flex size-6 items-center justify-center rounded text-slate-400 hover:text-slate-600"
        disabled={busy}
        title="导入迁移包"
        aria-label="导入迁移包"
        onClick={() => input.current?.click()}
      >
        <Archive className="size-3.5" />
      </button>
    </>
  )
}
export function PlanChanges({ plan }: { plan?: Plan }) {
  return (
    <>
      {' '}
      {plan && (!!plan.changedFiles || !!plan.dataFiles?.length) && (
        <div className="grid w-full max-h-64 gap-1 overflow-auto break-all text-left text-xs">
          {!!plan.dataFiles?.length && (
            <strong className="text-red-700 dark:text-red-300">已阻止覆盖运行数据 · {plan.dataFiles.join('、')}</strong>
          )}
          {!!plan.manualFiles?.length && <span>需人工检查 · {plan.manualFiles.join('、')}</span>}
          {!!plan.migrations?.length && (
            <span className="text-orange-700 dark:text-orange-300">数据迁移 · {plan.migrations.join('、')}</span>
          )}
          {plan.syncDependencies && <span className="text-amber-700 dark:text-amber-300">依赖变更 · 更新时自动安装工作区依赖</span>}
          {plan.allowed && !plan.syncDependencies && !plan.migrations?.length &&
            <span className="text-emerald-700 dark:text-emerald-300">常规更新 · 无需安装依赖</span>}
          <strong>
            {plan.changedFiles} 个文件 · {plan.sensitiveFiles || 0} 个敏感文件 ·{' '}
            {plan.changeCount || 0} 项声明变更
          </strong>
          {plan.changes?.map((row, i) => (
            <div key={i}>
              {row.group} · {row.name} · {row.action}{' '}
              {[row.before, row.after].filter(Boolean).join(' → ')}
            </div>
          ))}
          {(plan.changeCount || 0) > (plan.changes?.length || 0) && (
            <span>仅显示前 {plan.changes?.length} 项</span>
          )}
        </div>
      )}
    </>
  )
}
export function PluginPreflight({
  root,
  name,
  busy
}: {
  root: string
  name: string
  busy: boolean
}) {
  const [loading, setLoading] = useState(false)
  const [note, setNote] = useState('')
  const [plan, setPlan] = useState<Plan>()
  async function check() {
    setPlan(undefined)
    setNote('')
    setLoading(true)
    try {
      const p = await preflight(root, name)
      setPlan(p)
      setNote(
        [p.current, p.target?.slice(0, 8)].filter(Boolean).join(' → ') +
          ' · ' +
          p.advice
      )
    } catch (e) {
      setNote(message(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Button
        variant="secondary"
        size="sm"
        disabled={busy || loading}
        onClick={() => void check()}
      >
        {loading ? '正在检查…' : '更新预检'}
      </Button>
      <span role="status">{note}</span>
      <PlanChanges plan={plan} />
    </div>
  )
}
function Trend({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values)
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-20 shrink-0">{label}</span>
      <div className="flex h-8 flex-1 items-end gap-px">
        {values.map((v, i) => (
          <span
            key={i}
            title={String(v)}
            className="max-w-4 flex-1 rounded-sm bg-sky-500"
            style={{ height: Math.max(3, (100 * v) / max) + '%' }}
          />
        ))}
      </div>
      <span className="tabular-nums">
        {values[0]} → {values.at(-1)}
      </span>
    </div>
  )
}
function ResourcePanel({ root }: { root: string }) {
  const [name, setName] = useState('')
  const {
    currentData: data,
    isFetching,
    refetch,
    error
  } = resources.useRead(
    { root, package: name },
    { pollingInterval: 30000, refetchOnMountOrArgChange: true }
  )
  const proc = data?.process.at(-1)
  return (
    <div className="grid gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {name && (
          <Button variant="ghost" onClick={() => setName('')}>
            全部插件
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          刷新采样
        </Button>
        {proc && (
          <span>
            进程 CPU {proc.cpu}% · RSS {Math.round(proc.rss / 1048576)} MiB · 堆{' '}
            {Math.round(proc.heap / 1048576)} MiB
          </span>
        )}
      </div>
      {error ? (
        <p role="alert">
          {(error as { data?: { error?: string } }).data?.error ||
            '无法读取资源采样'}
        </p>
      ) : null}
      {!error && data?.plugins.length === 0 && <p>暂无插件记录</p>}
      {!error &&
        data?.plugins.map(p => (
          <section key={p.name} className="grid gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{p.name}</strong>
              {!name && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setName(p.name)}
                >
                  查看趋势
                </Button>
              )}
            </div>
            <span>
              近一小时 · 调用 {p.count} 次 · 异常 {p.errors} 次 · 累计 {p.ms} ms
            </span>
            <Trend label="监听数" values={p.points.map(v => v.listeners)} />
            <Trend label="定时任务" values={p.points.map(v => v.schedules)} />
            <Trend label="耗时 ms/分" values={p.handlers.map(v => v.ms)} />
            {name && (
              <details>
                <summary>每分钟明细</summary>
                {[...p.handlers].reverse().map(h => (
                  <p key={h.time}>
                    {new Date(h.time).toLocaleTimeString()} · {h.count} 次 ·{' '}
                    {h.errors} 异常 · {h.ms} ms
                  </p>
                ))}
              </details>
            )}
          </section>
        ))}
      {data?.truncated && <p>仅显示部分插件</p>}
    </div>
  )
}

function Backups({ root }: { root: string }) {
  const [rows, setRows] = useState<Backup[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  async function run(action: string, id = '') {
    let name = ''
    if (action === 'restore') {
      name = window.prompt('输入新目录名，原机器人保持运行。')?.trim() || ''
      if (!name) return
    }
    if (
      (action === 'download' || action === 'backup') &&
      !window.confirm('迁移包包含配置和可能的登录凭据，请妥善保管。继续？')
    )
      return
    setBusy(true)
    setNote('')
    try {
      const args = { root, id, name, confirm: 'true' }
      if (action === 'backup') await transfer('backup', args)
      if (action === 'download') {
        const blob = await transfer<Blob>('download', args)
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = id + '.alx.zip'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      }
      if (action === 'restore') {
        const result = await transfer<{ path: string }>('restore', args)
        window.alert('已恢复到 ' + result.path + '，尚未安装依赖或启动。')
        window.location.reload()
      }
      const items = await transfer<Backup[]>('list', { root })
      setRows(items)
      if (!items.length) setNote('暂无备份')
    } catch (e) {
      setNote(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid gap-3 text-sm">
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => void run('backup')}>
          创建迁移包
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void run('list')}
        >
          查看备份
        </Button>
      </div>
      <p role="status">{busy ? '处理中…' : note}</p>
      {rows.map(row => (
        <section key={row.id} className="grid gap-2 rounded-lg border p-3">
          <strong>
            {row.reason} · {new Date(row.created).toLocaleString()}
          </strong>
          <span>
            {row.files} 个文件 · {(row.size / 1048576).toFixed(2)} MiB · 跳过{' '}
            {row.skipped} 项
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run('download', row.id)}
            >
              下载迁移包
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run('restore', row.id)}
            >
              恢复为新机器人
            </Button>
          </div>
        </section>
      ))}
    </div>
  )
}
type Incidents = {
  truncated: boolean
  groups: Array<{
    plugin: string
    phase: string
    category: string
    occurrences: Array<{ time: number; traceId?: string }>
  }>
}
const incidents = queryEndpoint<Incidents, { root: string }>(
  'pluginIncidents',
  {
    query: args =>
      'robot/diagnostics?' +
      new URLSearchParams({ ...args, view: 'plugin-errors' })
  }
)
const phaseNames: Record<string, string> = {
  middleware: '中间件',
  response: '响应',
  subscribe: '订阅',
  route: '路由',
  context: '上下文',
  load: '加载',
  lifecycle: '生命周期',
  schedule: '定时任务',
  delivery: '消息发送',
  other: '其他'
}
function PluginErrors({ root }: { root: string }) {
  const {
    currentData: data,
    isFetching,
    error,
    refetch
  } = incidents.useRead({ root }, { refetchOnMountOrArgChange: true })
  const [filter, setFilter] = useState('')
  const groups = data?.groups.filter(g => g.plugin.includes(filter.trim()))
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex flex-wrap gap-2 items-center">
        <input
          aria-label="筛选插件"
          placeholder="筛选插件"
          className="min-w-0 rounded-md border bg-transparent p-2"
          value={filter}
          onChange={e => setFilter(e.target.value)}
        />
        <Button
          variant="secondary"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          刷新异常
        </Button>
      </div>
      {error ? (
        <p role="alert">
          {(error as { data?: { error?: string } }).data?.error ||
            '无法读取插件异常'}
        </p>
      ) : isFetching ? (
        '正在读取…'
      ) : (
        <>
          {!groups?.length && <span>近 24 小时无匹配异常</span>}
          {groups?.map(g => (
            <details
              key={JSON.stringify([g.plugin, g.phase, g.category])}
              className="rounded-lg border p-3 break-all"
            >
              <summary className="cursor-pointer">
                {g.plugin} · {phaseNames[g.phase] || g.phase} · {g.category} ·{' '}
                {g.occurrences.length} 次 ·{' '}
                {new Date(g.occurrences[0].time).toLocaleString()}
              </summary>
              <div className="mt-2 grid gap-1 max-h-64 overflow-auto text-xs tabular-nums">
                {g.occurrences.map((item, i) => (
                  <div key={i}>
                    {new Date(item.time).toLocaleString()}{' '}
                    {item.traceId && <code>{item.traceId}</code>}
                  </div>
                ))}
              </div>
            </details>
          ))}
          {data?.truncated && <span>仅显示最近记录</span>}
        </>
      )}
    </div>
  )
}
export function RobotMaintenance({ root }: { root: string }) {
  const [panel, setPanel] = useState('插件资源')
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {['插件资源', '插件异常', '备份与迁移'].map(item => (
          <Button
            key={item}
            variant={panel === item ? 'secondary' : 'ghost'}
            onClick={() => setPanel(item)}
          >
            {item}
          </Button>
        ))}
      </div>
      {panel === '插件异常' ? (
        <PluginErrors root={root} />
      ) : panel === '备份与迁移' ? (
        <Backups root={root} />
      ) : (
        <ResourcePanel root={root} />
      )}
    </div>
  )
}
