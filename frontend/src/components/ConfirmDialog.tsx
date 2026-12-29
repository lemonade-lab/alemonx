import { useId, type ReactNode } from 'react'
import { AlertTriangle, Info, X } from './icons'
import { Button } from './Button'
import { Modal } from './Modal'

type Props = {
  children?: ReactNode
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  confirmIcon?: ReactNode
  cancelLabel?: string
  subtitle?: string
  busy?: boolean
  destructive?: boolean
  onCancel: () => void
  onConfirm: () => void
}

// Shared confirmation surface for any action that changes the local project.
// It deliberately uses the same geometry as the other application dialogs.
export function ConfirmDialog({
  open,
  children,
  title,
  message,
  confirmLabel = '确认继续',
  confirmIcon,
  cancelLabel = '取消',
  subtitle = '',
  busy,
  destructive = false,
  onCancel,
  onConfirm
}: Props) {
  const descriptionID = useId()
  if (!open) return null
  return (
    <Modal
      open
      className="bg-slate-950/25 p-6"
      descriptionID={descriptionID}
      onClose={busy ? undefined : onCancel}
      ariaLabel={title}
    >
      <section
        className="modal-surface flex max-h-[min(420px,calc(100dvh-32px))] w-full max-w-md min-h-0 flex-col gap-4 overflow-hidden"
        onMouseDown={event => event.stopPropagation()}
      >
        <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
          <i
            data-danger={destructive}
            className="inline-flex size-8.5 items-center justify-center rounded-lg bg-(--theme-accent-soft) text-(--theme-accent-text) data-[danger=true]:bg-(--theme-danger-soft) data-[danger=true]:text-(--theme-danger-text)"
          >
            {destructive ? (
              <AlertTriangle className="size-4.25" aria-hidden="true" />
            ) : (
              <Info className="size-4.25" aria-hidden="true" />
            )}
          </i>
          <div className="grid min-w-0 gap-0.5">
            <strong className="text-sm">{title}</strong>
            {subtitle && (
              <small className="text-[11px] text-(--theme-text-secondary)">
                {subtitle}
              </small>
            )}
          </div>
          <Button
            variant="icon"
            disabled={busy}
            onClick={onCancel}
            aria-label="关闭确认"
          >
            <X className="size-4" />
          </Button>
        </header>
        <div className="grid min-h-0 gap-3 overflow-y-auto">
          <p
            id={descriptionID}
            className="m-0 whitespace-pre-line break-words text-xs leading-5 text-(--theme-text-secondary)"
          >
            {message}
          </p>
          {children}
        </div>
        <footer className="flex shrink-0 justify-end gap-2">
          <Button
            variant="secondary"
            data-initial-focus={destructive}
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          {confirmIcon ? (
            <Button
              variant="icon"
              aria-label={confirmLabel}
              title={confirmLabel}
              aria-busy={busy || undefined}
              disabled={busy}
              onClick={event => {
                if (!busy && event.detail < 2) onConfirm()
              }}
            >
              {confirmIcon}
            </Button>
          ) : (
            <Button
              variant={destructive ? 'danger' : 'primary'}
              loading={busy}
              onClick={event => {
                if (!busy && event.detail < 2) onConfirm()
              }}
            >
              {confirmLabel}
            </Button>
          )}
        </footer>
      </section>
    </Modal>
  )
}
