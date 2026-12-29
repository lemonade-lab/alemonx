// Adapted from shadcn/ui (new-york-v4), see LICENSE.shadcn.
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { GLOBAL_MODAL_Z_INDEX } from '../Modal'

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-center"
      visibleToasts={3}
      closeButton
      duration={8000}
      offset={16}
      style={{ zIndex: GLOBAL_MODAL_Z_INDEX + 2 }}
      toastOptions={{
        closeButtonAriaLabel: '关闭提示',
        style: {
          background: 'var(--theme-surface-panel)',
          color: 'var(--theme-text-primary)',
          border: '1px solid var(--theme-border-default)',
          boxShadow: 'var(--theme-shadow-pop)'
        },
        classNames: {
          success: '[&_[data-icon]]:text-green-500',
          error: '[&_[data-icon]]:text-red-500',
          warning: '[&_[data-icon]]:text-amber-500',
          info: '[&_[data-icon]]:text-blue-500'
        }
      }}
      {...props}
    />
  )
}
