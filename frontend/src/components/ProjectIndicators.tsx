import cn from 'classnames'
import { platformLogoIcon } from './dashboardProjectUtils'

export function PlatformLogo({
  logo,
  className
}: {
  logo?: string
  className?: string
}) {
  const Icon = platformLogoIcon(logo)
  return <Icon className={className ?? 'size-4'} />
}
// StatusDot is a small state indicator for a running process. active means
// running (pulsing green dot), stopping means a graceful shutdown is in
// progress (amber), and muted with a label means "registered but not running".
export function StatusDot({
  active,
  stopping,
  label
}: {
  active?: boolean
  stopping?: boolean
  label?: string
}) {
  if (!active && !stopping && !label) return null
  const tone = active
    ? 'bg-emerald-500'
    : stopping
      ? 'bg-amber-500'
      : 'bg-slate-300 dark:bg-slate-600'
  return (
    <span className="inline-flex items-center gap-1.5">
      <i
        className={cn(
          'inline-block size-2 rounded-full',
          tone,
          active && 'animate-pulse'
        )}
        aria-hidden="true"
      />
      {label && (
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {label}
        </span>
      )}
    </span>
  )
}
