import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  FlipHorizontal,
  FlipVertical,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Scan
} from './icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger
} from './ui/dialog'

const initial = { x: 0, y: 0, scale: 1, angle: 0, horizontal: 1, vertical: 1 }
type Point = { x: number; y: number }

export function ImagePreview({
  src,
  alt,
  className,
  style
}: {
  src: string
  alt: string
  className?: string
  style?: CSSProperties
}) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(initial)
  const pointers = useRef(new Map<number, Point>())
  function zoom(factor: number) {
    setView(v => ({ ...v, scale: Math.min(50, Math.max(1, v.scale * factor)) }))
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const points = pointers.current
    const previous = points.get(event.pointerId)
    if (!previous) return
    const next = { x: event.clientX, y: event.clientY }
    points.set(event.pointerId, next)
    if (points.size === 2) {
      const other = Array.from(points.values()).find(point => point !== next)!
      const distance = (p: Point) => Math.hypot(p.x - other.x, p.y - other.y)
      if (distance(previous) > 0) zoom(distance(next) / distance(previous))
    } else if (points.size === 1) {
      setView(v => ({
        ...v,
        x: v.x + next.x - previous.x,
        y: v.y + next.y - previous.y
      }))
    }
  }
  const controls = [
    [
      '水平翻转',
      FlipHorizontal,
      () => setView(v => ({ ...v, horizontal: -v.horizontal }))
    ],
    [
      '垂直翻转',
      FlipVertical,
      () => setView(v => ({ ...v, vertical: -v.vertical }))
    ],
    [
      '逆时针旋转',
      RotateCcw,
      () => setView(v => ({ ...v, angle: v.angle - 90 }))
    ],
    [
      '顺时针旋转',
      RotateCw,
      () => setView(v => ({ ...v, angle: v.angle + 90 }))
    ],
    ['缩小', ZoomOut, () => zoom(1 / 1.5)],
    ['放大', ZoomIn, () => zoom(1.5)],
    ['重置', Scan, () => setView(initial)]
  ] as const
  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) {
      setView(initial)
      pointers.current.clear()
    }
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="预览图片"
          aria-description={alt}
          className="group relative inline-block max-w-full cursor-zoom-in align-middle"
        >
          <img src={src} alt={alt} style={style} className={className} />
          <span className="absolute inset-0 grid place-items-center rounded-md bg-black/45 text-sm text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            预览
          </span>
        </button>
      </DialogTrigger>
      <DialogContent
        className="flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-black/40 text-white"

        onClick={e => e.stopPropagation()}
      >
        <DialogTitle className="sr-only">图片预览</DialogTitle>
        <DialogDescription className="sr-only">
          {alt}。使用工具栏缩放或旋转，按 Esc 关闭预览。
        </DialogDescription>
        <div
          className="grid size-full touch-none place-items-center select-none"
          onClick={e => {
            if (e.target === e.currentTarget) changeOpen(false)
          }}
          onWheel={e => zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
          onPointerDown={e => {
            if (e.button !== 0 || e.target === e.currentTarget) return
            const target = e.target as HTMLElement
            target.setPointerCapture(e.pointerId)
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          }}
          onPointerMove={move}
          onLostPointerCapture={e => pointers.current.delete(e.pointerId)}
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            className="max-h-[85dvh] max-w-full cursor-grab object-contain active:cursor-grabbing"
            onDoubleClick={() =>
              view.scale === 1 ? zoom(2) : setView(initial)
            }
            style={{
              transform: `translate(${view.x}px,${view.y}px) rotate(${view.angle}deg) scale(${view.scale * view.horizontal},${view.scale * view.vertical})`
            }}
          />
        </div>
        <div className="absolute bottom-6 flex max-w-full items-center rounded-full bg-black/60 p-1">
          {controls.map(([label, Icon, action]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              disabled={
                (label === '缩小' && view.scale === 1) ||
                (label === '放大' && view.scale === 50)
              }
              className="grid size-10 place-items-center rounded-full hover:bg-white/20 disabled:opacity-40"
              onClick={action}
            >
              <Icon size={18} />
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
