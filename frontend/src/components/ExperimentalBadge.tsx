import cn from 'classnames'

export function ExperimentalBadge({
  id,
  className
}: {
  id: string
  className?: string
}) {
  return (
    <span
      id={id}
      title="实验功能可能调整，使用前请保存重要内容"
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-(--theme-warning) bg-(--theme-warning-soft) px-1 text-[10px] leading-3 font-semibold text-(--theme-warning-text) shadow-xs',
        className
      )}
    >
      实验性
    </span>
  )
}
