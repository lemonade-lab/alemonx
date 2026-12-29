import type { ComponentProps } from 'react'
import cn from 'classnames'

// Native controls retain browser input methods, password managers and mobile pickers.
const validity = 'aria-invalid:border-(--theme-danger-text)'

export function TextInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input data-slot="input" className={cn(validity, className)} {...props} />
  )
}
export function NativeSelect({
  className,
  ...props
}: ComponentProps<'select'>) {
  return (
    <select
      data-slot="native-select"
      className={cn(validity, className)}
      {...props}
    />
  )
}
export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(validity, className)}
      {...props}
    />
  )
}
