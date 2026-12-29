import cn from 'classnames'

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700',
        className
      )}
    />
  )
}
