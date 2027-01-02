import scrollbarCSS from '../styles/base/scrollbars.css?inline'

// Show the nearest scrolling ancestor for each axis. No wrapper nodes, padding
// compensation, or per-panel observers: editors and virtual lists keep their
// original scroll element and all native input handlers.
export function installOverlayScrollbars(doc: Document) {
  const win = doc.defaultView
  if (!win || !doc.body || doc.head.querySelector('[data-alx-scrollbar-theme]'))
    return
  // load does not bubble. Capture frame navigations too; cross-origin
  // documents have null contentDocument and retain their own page styles.
  doc.addEventListener(
    'load',
    event => {
      const target = event.target as HTMLIFrameElement | null
      if (target?.tagName === 'IFRAME' && target.contentDocument)
        installOverlayScrollbars(target.contentDocument)
    },
    true
  )
  const styleOf = win.getComputedStyle.bind(win)
  const requestFrame = win.requestAnimationFrame.bind(win)
  const style = doc.createElement('style')
  style.dataset.alxScrollbarTheme = 'true'
  style.textContent = scrollbarCSS
  doc.head.append(style)

  const makeThumb = (axis: 'x' | 'y') => {
    const thumb = doc.createElement('div')
    thumb.dataset.alxThumb = axis
    thumb.setAttribute('aria-hidden', 'true')
    thumb.hidden = true
    doc.body.append(thumb)
    return thumb
  }
  const vertical = makeThumb('y')
  const horizontal = makeThumb('x')
  const abort = new AbortController()
  const signal = abort.signal
  let active: Element | null = null
  let drag: {
    target: Element
    vertical: boolean
    start: number
    offset: number
    scale: number
  } | null = null
  let frame = 0
  let idle = 0

  function hide() {
    if (drag || vertical.matches(':hover') || horizontal.matches(':hover'))
      return
    vertical.hidden = horizontal.hidden = true
    active = null
  }
  function scheduleHide() {
    clearTimeout(idle)
    idle = window.setTimeout(hide, 1200)
  }
  function draw() {
    frame = 0
    vertical.hidden = horizontal.hidden = true
    if (!active?.isConnected) return
    // Keep intentionally bare rails and editor-provided custom handles clear.
    if (
      active.closest(
        '.terminal-tab-viewport,[data-window-rail-links],[class~="[scrollbar-width:none]"],.monaco-scrollable-element'
      )
    )
      return
    for (let el: Element | null = active; el; el = el.parentElement) {
      const root = el === doc.scrollingElement
      const css = styleOf(el)
      const scrollable = (overflow: string) =>
        /^(auto|scroll|overlay)$/.test(overflow) ||
        (root && overflow === 'visible')
      const y =
        vertical.hidden &&
        scrollable(css.overflowY) &&
        el.scrollHeight > el.clientHeight
      const x =
        horizontal.hidden &&
        scrollable(css.overflowX) &&
        el.scrollWidth > el.clientWidth
      if (!x && !y) continue
      const rect = el.getBoundingClientRect()
      const left = root ? 0 : rect.left + el.clientLeft
      const top = root ? 0 : rect.top + el.clientTop
      if (y) drawThumb(vertical, el, left, top, css.direction === 'rtl')
      if (x) drawThumb(horizontal, el, left, top, css.direction === 'rtl')
      if (!vertical.hidden && !horizontal.hidden) break
    }
  }

  function drawThumb(
    thumb: HTMLElement,
    target: Element,
    left: number,
    top: number,
    rtl: boolean
  ) {
    const y = thumb === vertical
    const size = y ? target.clientHeight : target.clientWidth
    const range = (y ? target.scrollHeight : target.scrollWidth) - size
    const track = size - 10
    if (track < 12 || !range) return
    const length = Math.min(
      track - 1,
      Math.max(24, (track * size) / (range + size))
    )
    const scale = range / (track - length)
    const offset = y ? target.scrollTop : target.scrollLeft
    const position =
      Math.max(0, Math.min(range, !y && rtl ? range + offset : offset)) / scale
    const x = left + (y ? (rtl ? 0 : target.clientWidth - 8) : 2 + position)
    const yPos = top + (y ? 2 + position : target.clientHeight - 8)
    Object.assign(thumb.style, {
      width: (y ? 8 : length) + 'px',
      height: (y ? length : 8) + 'px',
      transform: `translate3d(${x}px,${yPos}px,0)`
    })
    thumb.hidden = false
    thumb.onpointerdown = e => {
      if (e.button !== 0 || drag) return
      e.preventDefault()
      thumb.setPointerCapture(e.pointerId)
      drag = {
        target,
        vertical: y,
        start: y ? e.clientY : e.clientX,
        offset,
        scale
      }
    }
  }

  function show(event: Event) {
    if (drag) return
    const target =
      event.target === doc
        ? doc.scrollingElement
        : (event.target as Element | null)
    if (
      !target ||
      target === vertical ||
      target === horizontal ||
      target.nodeType !== 1
    )
      return
    active = target
    if (!frame) frame = requestFrame(draw)
    scheduleHide()
  }
  for (const thumb of [vertical, horizontal]) {
    thumb.onpointermove = e => {
      if (!drag || !thumb.hasPointerCapture(e.pointerId)) return
      const { target, vertical: y, start, offset, scale } = drag
      target.scrollTo({
        [y ? 'top' : 'left']:
          offset + ((y ? e.clientY : e.clientX) - start) * scale,
        behavior: 'instant'
      })
      if (!frame) frame = win.requestAnimationFrame(draw)
    }
    thumb.onlostpointercapture = () => {
      drag = null
      scheduleHide()
    }
    thumb.onpointerleave = scheduleHide
  }
  doc.addEventListener('scroll', show, { capture: true, passive: true, signal })
  doc.addEventListener('pointerover', show, { passive: true, signal })
  win.addEventListener('resize', hide, { signal })
  win.addEventListener(
    'pagehide',
    event => {
      if (event.persisted) return
      abort.abort()
      clearTimeout(idle)
      win.cancelAnimationFrame(frame)
    },
    { once: true }
  )
}
