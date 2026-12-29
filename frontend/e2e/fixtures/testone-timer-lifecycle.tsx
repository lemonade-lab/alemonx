import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useTimerManager } from '@testone/hook/TimerManager'

function Tasks({ onTick }: { onTick: () => void }) {
  const manager = useTimerManager()
  const task = manager.tasks[0]
  return (
    <>
      <button onClick={() => manager.createTask({
        name: '测试任务', interval: 1000, autoStart: true, callback: onTick
      })}>创建任务</button>
      {task && (
        <>
          <span>{task.isRunning ? '运行中' : '已停止'}，执行 {task.executionCount} 次</span>
          <button onClick={() => manager.stopTask(task.id)}>停止任务</button>
          <button onClick={() => manager.startTask(task.id)}>重新启动</button>
        </>
      )}
    </>
  )
}

export function TimerLifecycle() {
  const [active, setActive] = useState(true)
  const [ticks, setTicks] = useState(0)
  return (
    <>
      {active && <Tasks onTick={() => setTicks(count => count + 1)} />}
      <button onClick={() => setActive(false)}>关闭任务面板</button>
      <output aria-label="触发次数">{ticks}</output>
    </>
  )
}

createRoot(document.getElementById('testone')!).render(<TimerLifecycle />)
