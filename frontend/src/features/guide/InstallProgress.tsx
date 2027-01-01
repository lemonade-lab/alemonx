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
          {seconds >= 15 && <p>安装中，请保持页面打开。</p>}
        </>
      )}
      {creation.status === 'ready' && <strong role="status">安装完成</strong>}
      {creation.failedStage && <strong>{creation.failedStage}未完成</strong>}
      {creation.resume && <p>文件已保留，可继续安装。</p>}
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
