import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'

export interface VirtualizedListProps<T> {
  items: T[]
  followEnd?: boolean
  onNearEndChange?: (near: boolean) => void
  render: (item: T, index: number) => ReactNode
  itemKey: (item: T, index: number) => string | number
  estimateHeight?: number // 预估高度
  overscan?: number // 额外缓冲
  className?: string
  onRangeChange?: (start: number, end: number) => void
}

interface ItemMeta {
  h: number
  top: number
}
const DEFAULT_EST = 60

function rowOffsets(count: number, heights: number[], estimate: number) {
  const rows: ItemMeta[] = []
  let top = 0
  for (let i = 0; i < count; i++) {
    const h = heights[i] ?? estimate
    rows.push({ h, top })
    top += h
  }
  return { rows, total: top }
}

function visibleRange(
  rows: ItemMeta[],
  scroll: number,
  height: number,
  overscan: number
) {
  if (!height) return { start: 0, end: rows.length - 1 }
  let low = 0
  let high = rows.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (rows[mid].top + rows[mid].h <= scroll) low = mid + 1
    else high = mid
  }
  let end = low
  while (end < rows.length && rows[end].top < scroll + height) end++
  return {
    start: Math.max(0, low - overscan),
    end: Math.min(end + overscan, rows.length - 1)
  }
}

export function VirtualizedList<T>({
  items,
  render,
  itemKey,
  followEnd = false,
  onNearEndChange,
  estimateHeight = DEFAULT_EST,
  overscan = 6,
  className,
  onRangeChange
}: VirtualizedListProps<T>) {
  const ref = useRef<HTMLElement | null>(null)
  const [vh, setVh] = useState(0)
  const [st, setSt] = useState(0)
  const [heights, setHeights] = useState<number[]>([])
  const nodeRef = useRef<Record<number, HTMLDivElement | null>>({})
  const { rows, total } = rowOffsets(items.length, heights, estimateHeight)
  const { start, end } = visibleRange(rows, st, vh, overscan)

  useEffect(() => {
    onRangeChange?.(start, end)
  }, [start, end, onRangeChange])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => {
      setSt(el.scrollTop)
      onNearEndChange?.(el.scrollHeight - el.scrollTop - el.clientHeight <= 80)
    }
    setVh(el.clientHeight)
    el.addEventListener('scroll', onScroll, { passive: true })
    const ro = new ResizeObserver(() => setVh(el.clientHeight))
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [onNearEndChange])

  // After a row is measured again, keep the newest message visible only for
  // readers who were already at the end of the conversation.
  useLayoutEffect(() => {
    const element = ref.current
    if (!followEnd || !element) return
    element.scrollTop = element.scrollHeight
    setSt(element.scrollTop)
  }, [followEnd, total, vh])

  // Measure after commit. A single snapshot updates offsets for all affected rows.
  useLayoutEffect(() => {
    let next: number[] | undefined
    for (let i = start; i <= end; i++) {
      const height = nodeRef.current[i]?.getBoundingClientRect().height
      if (height && height !== rows[i].h) {
        if (!next) next = heights.slice(0, items.length)
        next[i] = height
      }
    }
    if (next) setHeights(next)
  }, [start, end, items, heights, rows])

  const children: ReactNode[] = []
  for (let index = start; index <= end; index++) {
    const i = index
    const it = items[i]
    const m = rows[i]
    children.push(
      <div
        key={itemKey(it, i)}
        ref={(el: HTMLDivElement | null) => {
          nodeRef.current[i] = el
        }}
        style={{ position: 'absolute', top: m.top, left: 0, right: 0 }}
      >
        {render(it, i)}
      </div>
    )
  }

  return (
    <section
      ref={ref}
      className={className || 'overflow-auto relative'}
      style={{ contain: 'strict' }}
    >
      <div style={{ height: total, position: 'relative' }}>{children}</div>
    </section>
  )
}

export default VirtualizedList
