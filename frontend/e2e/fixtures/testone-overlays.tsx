import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ImagePreview } from '../../src/components/ImagePreview'
import { TooltipProvider } from '../../src/components/ui/tooltip'
import { Toaster } from '../../src/components/ui/sonner'
import { Message } from '@testone/core/message'
import ModalStopAllConfirm from '@testone/pages/modals/ModalStopAllConfirm'

export function Overlays() {
  const [open, setOpen] = useState(false)
  return (
    <TooltipProvider delayDuration={300}>
      <Toaster />
      <button onClick={() => setOpen(true)}>停止任务</button>
      <ModalStopAllConfirm
        open={open}
        tasks={[{ id: 'one', name: '循环指令甲', isRunning: true, executionCount: 1 }]}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false)
          Message.success('任务已停止')
        }}
      />
      <ImagePreview src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='120'%3E%3Crect width='180' height='120' fill='teal'/%3E%3C/svg%3E" alt="测试图片" />
    </TooltipProvider>
  )
}

createRoot(document.getElementById('testone')!).render(<Overlays />)
