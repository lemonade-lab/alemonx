import { X } from './icons'
import { Button } from './Button'

// Errors are transient guidance, not a second permanent page. Every instance
// therefore has the same close affordance and remains readable to screen readers.
export function ErrorNotice({
  message,
  onClose
}: {
  message: string
  onClose: () => void
}) {
  return (
    <aside
      className="fixed left-1/2 top-4.5 z-100 flex w-[min(calc(100vw-32px),760px)] -translate-x-1/2 items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800 shadow-[0_12px_32px_rgb(178_58_58/0.18)]"
      role="alert"
      aria-atomic="true"
    >
      <span className="max-h-[40dvh] min-w-0 overflow-auto whitespace-pre-wrap wrap-anywhere select-text">
        {message}
      </span>
      <Button
        variant="icon"
        className="-mr-1 -mt-0.5 size-7 shrink-0 bg-transparent text-red-700 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-300"
        onClick={onClose}
        aria-label="关闭错误提示"
      >
        <X className="size-4" />
      </Button>
    </aside>
  )
}
