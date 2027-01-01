import { useRef, type ReactNode, type MouseEventHandler } from 'react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription
} from '../../../../components/ui/dialog'
import { Button } from '@testone/ui/Button'

interface Props {
  open: boolean
  titleIcon: ReactNode
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  width?: number
  onCancel: () => void
  onOk: MouseEventHandler<HTMLButtonElement>
  okText: string
}

export default function BaseModal({
  open,
  titleIcon,
  title,
  description,
  children,
  width = 300,
  onCancel,
  onOk,
  okText
}: Props) {
  const cancel = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onCancel()
      }}
    >
      <DialogContent
        className="testone-modal rounded-lg text-sm"
        {...(!description ? { 'aria-describedby': undefined } : {})}
        style={{ width }}
        onOpenAutoFocus={event => {
          previousFocus.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null
          if (cancel.current) {
            event.preventDefault()
            cancel.current.focus()
          }
        }}
        onCloseAutoFocus={event => {
          if (previousFocus.current?.isConnected) {
            event.preventDefault()
            previousFocus.current.focus()
          }
        }}
      >
        <header className="flex min-h-8 items-center gap-3 mb-2">
          {titleIcon}
          <div>
            <DialogTitle className="text-lg font-semibold text-[var(--editor-foreground)] flex items-center gap-2">
              {title}
            </DialogTitle>
            {description && <DialogDescription className="text-[11px] mt-0.5 text-[var(--descriptionForeground)]">
              {description}
            </DialogDescription>}
          </div>
        </header>
        {children}
        <footer className="mt-3 flex justify-end gap-3">
          <Button
            type="button"
            ref={cancel}
            onClick={onCancel}
            className="bg-[var(--button-background)] hover:bg-[var(--button-hoverBackground)] text-[var(--button-foreground)] border border-[var(--button-border)]"
          >
            取消
          </Button>
          <Button
            type="button"
            className="bg-[var(--button-background)] hover:bg-[var(--button-hoverBackground)] text-[var(--button-foreground)] border border-[var(--button-border)] flex items-center gap-1"
            onClick={onOk}
          >
            {okText}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
