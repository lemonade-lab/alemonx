import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'

type Account = {
  platform: string
  botId: string
  state: string
  received: number
  sent: number
  failure: number
}
type Snapshot = {
  runtime?: { manager: string; kind: string; pid: number }
  health?: { configured: boolean; accounts: Account[] }
  configured: boolean
  port: number
}
function accountState(state: string) {
  return (
    (
      {
        ready: '已连接',
        observed: '已收到事件',
        connecting: '连接中',
        reconnecting: '重连中',
        offline: '离线',
        stopped: '已停止',
        error: '异常'
      } as Record<string, string>
    )[state] ?? '待确认'
  )
}
function activity(account: Account) {
  const time = (t: number) => new Date(t).toLocaleString()
  if (account.failure) return '最近回复失败 · ' + time(account.failure)
  if (account.sent && account.sent >= account.received)
    return '回复成功 · ' + time(account.sent)
  if (account.received) return '已收到消息 · ' + time(account.received)
  return '暂无收发记录'
}

export function RobotJourney({
  root,
  processLabel,
  onConnect,
  onTest,
  sandbox
}: {
  root: string
  processLabel: string
  onConnect: () => void
  onTest: () => void
  sandbox: boolean
}) {
  const [status, setStatus] = useState<Snapshot>()
  const [error, setError] = useState(false)
  const [sending, setSending] = useState(false)
  const [reply, setReply] = useState('')
  const [failure, setFailure] = useState('')
  const url = '/api/v1/robot/journey?' + new URLSearchParams({ root })
  useEffect(() => {
    if (!root) return
    const controller = new AbortController()
    let timer = 0
    async function refresh() {
      try {
        if (document.hidden) return
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error()
        const next = (await response.json()) as Snapshot
        if (!controller.signal.aborted) {
          setStatus(next)
          setError(false)
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(true)
          setStatus(undefined)
        }
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 5000)
      }
    }
    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [url, root, processLabel])

  async function sample() {
    setSending(true)
    setFailure('')
    setReply('')
    try {
      const response = await fetch(url, { method: 'POST' })
      const result = (await response.json()) as {
        reply?: string
        error?: string
      }
      if (!response.ok || !result.reply)
        throw new Error(result.error || '请重试')
      setReply(result.reply)
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : '请重试')
    } finally {
      setSending(false)
    }
  }

  const instance = status?.runtime
  const mode = instance
    ? instance.manager === 'pm2'
      ? 'PM2 后台'
      : instance.kind === 'dev'
        ? '开发模式'
        : '前台'
    : processLabel
  const accounts = status?.health?.accounts ?? []
  const online = accounts.filter(item => item.state === 'ready')
  const configured = status?.health?.configured ?? status?.configured
  const connection = error
    ? '状态暂不可用'
    : !status
      ? '检测中…'
      : accounts.length
        ? `${online.length} / ${accounts.length} 个账号已连接`
        : !configured
          ? '未配置平台'
          : !mode
            ? '已配置，等待启动'
            : !status.health
              ? '当前版本未上报状态'
              : '等待平台上报'
  const hint = error
    ? '无法确认运行状态，稍后自动重试。'
    : !status
      ? '正在读取机器人状态…'
      : !accounts.length && !configured
        ? '可先离线试发。接入真实平台时，选择连接包并填写账号配置，再启动机器人。'
        : !mode
          ? '启动机器人后，在聊天平台向它发送一条已启用的插件指令。'
          : !status.health
            ? '当前只能确认进程状态。可从运行日志核对平台是否登录。'
            : !online.length
              ? '请检查平台账号配置和登录日志。收到事件不代表连接仍在线。'
              : online.some(a => a.failure)
                ? '最近有回复失败，请检查日志中的平台权限和发送错误。'
                : online.some(a => a.sent && a.sent >= a.received)
                  ? '已记录成功收发。发送成功不代表对方已读。'
                  : online.some(a => a.received)
                    ? '已收到消息，尚未记录本次回复。请确认指令与已启用的插件匹配。'
                    : '请在真实聊天平台发送一条已启用的插件指令，这里会自动更新收发记录。'
  return (
    <section
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      aria-label="运行与连接"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>运行与连接</strong>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={sending}
            onClick={() => void sample()}
          >
            {sending ? '试发中…' : '试发你好'}
          </Button>
          <Button variant="secondary" onClick={onConnect}>
            配置平台
          </Button>
          {sandbox && (
            <Button variant="secondary" onClick={onTest}>
              测试项目插件
            </Button>
          )}
        </div>
      </div>
      <dl className="grid gap-2 @min-[480px]/robot-panel:grid-cols-3">
        {[
          [
            '机器人进程',
            mode
              ? mode + '运行中'
              : error
                ? '待确认'
                : status
                  ? '未检测到运行进程'
                  : '检测中…'
          ],
          [
            '应用服务',
            status?.port
              ? '端口 ' + status.port
              : instance
                ? '未开启'
                : '未确认'
          ],
          ['聊天平台', connection]
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800"
          >
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              {label}
            </dt>
            <dd className="mt-1 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {accounts.length > 0 && (
        <ul className="max-h-44 space-y-2 overflow-auto">
          {accounts.map(a => (
            <li
              key={JSON.stringify([a.platform, a.botId])}
              className="flex flex-wrap justify-between gap-2 break-all"
            >
              <span>
                {a.platform} · {a.botId} · {accountState(a.state)}
              </span>
              <span>{activity(a)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-slate-600 dark:text-slate-300">{hint}</p>
      <div
        className="rounded-lg bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900 dark:bg-sky-950 dark:text-sky-100"
        role="status"
      >
        {reply && (
          <p className="text-sm font-medium">
            你发出「你好」 · 模拟回复「{reply}」
          </p>
        )}
        {failure && <p>离线试发失败 · {failure}</p>}
        试发使用框架内置回声示例，不加载项目插件，也不会向聊天平台发送消息。
      </div>
    </section>
  )
}
