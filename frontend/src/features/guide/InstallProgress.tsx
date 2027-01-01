import { useEffect, useState } from 'react'
import type { Creation } from './types'

export function InstallProgress({ creation }: { creation: Creation | null }) {
  const [now, setNow] = useState(Date.now)
  const running = creation?.status === 'running'
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [running])
  if (!creation) return null
  const seconds = Math.max(
    0,
    Math.floor((now - (creation.started ?? now)) / 1000)
  )
  return (
    <div className="mt-3 grid gap-2 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
      {running && (
        <>
          <div className="flex flex-wrap justify-between gap-2">
            <strong role="status">
              {creation.stage} · {creation.detail}
            </strong>
            <span className="tabular-nums">已用 {seconds} 秒</span>
          </div>
          <progress aria-label="安装进行中" className="h-1.5 w-full" />
          {seconds >= 15 && (
            <p>
              首次安装可能需要下载较多依赖。请保持此页面打开，失败后可在这里重试。
            </p>
          )}
        </>
      )}
      {creation.status === 'ready' && (
        <p>
          进入运行页后，点「试发你好」体验模拟收发。接入真实平台还需要配置账号并启动机器人。
        </p>
      )}
      {creation.failedStage && <strong>{creation.failedStage}未完成</strong>}
      {creation.resume && (
        <p>
          项目文件已保留。解决错误后，可在当前工作台继续安装，已完成的步骤会跳过。
        </p>
      )}
      {!!creation.logs?.length && (
        <details>
          <summary className="cursor-pointer">查看安装日志</summary>
          <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-all text-xs">
            {creation.logs.join('\n')}
          </pre>
        </details>
      )}
    </div>
  )
}
