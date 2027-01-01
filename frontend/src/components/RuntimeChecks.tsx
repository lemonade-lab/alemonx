import { useState } from 'react'
import { Button } from './Button'
import {
  useDiagnosticChecksQuery,
  useSendTestImageMutation,
  type CheckScope
} from '../store/api/runtime'
const views = [
  ['duplicates', '重复回复'],
  ['image', '图片自检'],
  ['container', 'Docker 网络']
] as const
const kinds: Record<string, string> = {
  listener: '相似监听',
  schedule: '同周期任务',
  replies: '多次发送'
}
const outcomes: Record<string, string> = {
  accepted: '发送接口已确认',
  unconfirmed: '未确认发送结果，请先核对接收端',
  unavailable: '机器人不在线或账号不唯一',
  noImage: '图片生成失败'
}
const flag = (v?: boolean | null) =>
  v == null ? '未知' : v ? '已挂载' : '未检测到'
function ImageSend({ root }: { root: string }) {
  const [send, { isLoading }] = useSendTestImageMutation()
  const [botId, setBot] = useState('')
  const [destination, setDestination] = useState('')
  const [channel, setChannel] = useState(false)
  const [result, setResult] = useState('')
  async function submit() {
    if (
      isLoading ||
      !window.confirm(
        '确认用 ' +
          botId +
          ' 向' +
          (channel ? '群或频道' : '用户') +
          ' ' +
          destination +
          ' 发送一张测试图片？'
      )
    )
      return
    setResult('')
    try {
      const r = await send({
        root,
        botId: botId.trim(),
        destination: destination.trim(),
        channel,
        confirm: true
      }).unwrap()
      setResult(outcomes[r.delivery] || '发送结果未知')
    } catch {
      setResult(outcomes.unconfirmed)
    }
  }
  return (
    <details>
      <summary className="cursor-pointer">发送测试图片</summary>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          className="min-w-0 rounded border p-2"
          aria-label="机器人账号"
          placeholder="机器人账号"
          maxLength={128}
          disabled={isLoading}
          value={botId}
          onChange={e => setBot(e.target.value)}
        />
        <select
          className="rounded border"
          aria-label="接收类型"
          value={channel ? 'channel' : 'user'}
          disabled={isLoading}
          onChange={e => setChannel(e.target.value === 'channel')}
        >
          <option value="user">私聊</option>
          <option value="channel">群或频道</option>
        </select>
        <input
          className="min-w-0 rounded border p-2"
          aria-label="接收目标"
          placeholder={channel ? '群或频道 ID' : '用户 ID'}
          value={destination}
          maxLength={128}
          disabled={isLoading}
          onChange={e => setDestination(e.target.value)}
        />
        <Button
          disabled={isLoading || !botId.trim() || !destination.trim()}
          onClick={() => void submit()}
        >
          {isLoading ? '发送中…' : '确认发送'}
        </Button>
      </div>
      {result && <p role="status">{result}</p>}
    </details>
  )
}
export function RuntimeChecks({ root }: { root: string }) {
  const [view, setView] = useState<CheckScope>('duplicates')
  const {
    currentData: data,
    isFetching,
    error,
    refetch
  } = useDiagnosticChecksQuery(
    { root, view },
    { refetchOnMountOrArgChange: true }
  )
  return (
    <section className="grid gap-3 break-all text-sm">
      <div className="flex flex-wrap gap-2">
        {views.map(([id, title]) => (
          <Button
            key={id}
            variant={id === view ? 'secondary' : 'ghost'}
            aria-pressed={id === view}
            onClick={() => setView(id)}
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
            '无法完成检查'}
        </p>
      ) : null}
      {!error && data && (
        <>
          {data.multiple && (
            <strong>同一目录有多个实例，请核对是否重复登录</strong>
          )}
          {data.partial && <p>部分实例未能检查</p>}
          {data.instances?.map(row => (
            <div key={row.pid} className="grid gap-2 rounded-lg border p-3">
              <strong>
                {row.manager === 'pm2' ? 'PM2' : '前台'} · {row.kind} · PID{' '}
                {row.pid}
              </strong>
              {row.notice && <p>{row.notice}</p>}
              {row.report?.findings.length === 0 && <p>未发现重复迹象</p>}
              {row.report?.findings.map((f, i) => (
                <p key={i}>
                  {f.plugin} · {kinds[f.kind]} × {f.count} · {f.detail}
                </p>
              ))}
              {row.report?.truncated && <p>仅显示部分记录</p>}
            </div>
          ))}
          {data.chromium && (
            <>
              <p>
                Chromium ·{' '}
                {data.chromium === 'ok'
                  ? '截图成功'
                  : data.chromium === 'missing'
                    ? '未找到浏览器'
                    : '启动或截图失败'}
              </p>
              <p>Canvas · {data.canvas ? '渲染成功' : '渲染失败'}</p>
              <p>
                中文字体 · {data.font ? '字形正常' : '未验证，请检查中文字体'}
              </p>
              {Boolean(data.bytes) && <ImageSend root={root} />}
            </>
          )}
          {data.container !== undefined && (
            <>
              <strong>
                {data.container ? '容器环境' : '本机环境'} ·{' '}
                {data.addresses?.join(' · ') || '未检测到外部地址'}
              </strong>
              {Boolean(data.port) && (
                <p>
                  应用服务 · {data.address} · 端口 {data.port} ·{' '}
                  {data.reachable ? '可连接' : '未确认连接'}
                </p>
              )}
              <p>
                平台账号 {data.accounts} · 离线 {data.offline}
              </p>
              {data.container && (
                <p>
                  项目 {flag(data.projectMounted)} · 配置{' '}
                  {flag(data.configMounted)} · 插件 {flag(data.packagesMounted)}
                </p>
              )}
              {data.advice?.map(a => (
                <p key={a}>{a}</p>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}
