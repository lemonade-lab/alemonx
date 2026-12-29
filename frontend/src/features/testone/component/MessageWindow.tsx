import { navigateMenu } from '../../../components/ui/menuNavigation'
import { useEffect, useRef, useState } from 'react'
import {
  Code2,
  ListChecks,
  Pencil,
  Trash2,
  Undo2,
  X
} from '../../../components/icons'
import { MessageItem } from '@testone/typing'
import MessageRow from './MessageRow'
import { buildMessageKey } from '@testone/core/messageKey'
import VirtualizedList from './VirtualizedList'
import logger from '@testone/core/logger'
import { useViewportPopoverPosition } from '../../../hooks/useViewportPopoverPosition'

// 定义类型
type MessageWindowProps = {
  message: MessageItem[]
  onDelete: (item: MessageItem) => void // 左键删除或在选择模式下切换选择
  onSend: (value: string) => void
  onInput: (value: string) => void
  onButtonClick?: (
    item: MessageItem,
    buttonId: string,
    buttonData: string
  ) => void
  onReact?: (item: MessageItem, emoji: string) => void
  onRecall?: (item: MessageItem) => void
  onEdit?: (item: MessageItem) => void
  onInspect?: (item: MessageItem) => void
  UserId: string
  selectMode?: boolean
  selectedKeys?: string[]
  onConfirmDelete?: (item: MessageItem) => void // 非选择模式删除当前
  onExitSelectMode?: () => void // 退出选择模式
  onBulkDeleteSelected?: () => void // 删除所选（内部会自动关闭选择模式）
  onEnterSelectMode?: (item: MessageItem) => void // 非选择模式进入多选并选中当前
}

// 主消息窗口组件
function MessageWindow({
  message,
  onDelete,
  onSend = () => {},
  onInput = () => {},
  onButtonClick,
  onReact,
  onRecall,
  onEdit,
  onInspect,
  UserId,
  selectMode = false,
  selectedKeys = [],
  onConfirmDelete,
  onExitSelectMode,
  onBulkDeleteSelected,
  onEnterSelectMode
}: MessageWindowProps) {
  const MessageWindowRef = useRef<HTMLElement>(null)
  const [stickBottom, setStickBottom] = useState(true)
  const NEAR_BOTTOM_THRESHOLD = 80 // px 内视为粘底
  const [menu, setMenu] = useState<{
    x: number
    y: number
    item: MessageItem | null
  } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const menuStyle = useViewportPopoverPosition({
    anchor: menu ? new DOMRect(menu.x, menu.y, 0, 0) : null,
    open: Boolean(menu),
    popoverRef: menuRef
  })
  // 监听消息数量变化，自动滚动到底部
  const messageLength = message.length
  const virtual = messageLength > 300
  const empty = messageLength === 0
  const prevLenRef = useRef(messageLength)

  useEffect(() => {
    logger.info('message.len', prevLenRef.current, '->', messageLength)
    const decreased = prevLenRef.current > messageLength
    prevLenRef.current = messageLength
    if (decreased) return // 数据减少不滚动
    if (virtual || !stickBottom) return // 非粘底不滚动
    const el = MessageWindowRef.current
    if (!el) return
    const frame = requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth'
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [messageLength, stickBottom, virtual])

  useEffect(() => {
    const el = MessageWindowRef.current
    if (!el || virtual || empty) return
    const handleScroll = () => {
      const distance = el.scrollHeight - (el.scrollTop + el.clientHeight)
      setStickBottom(distance <= NEAR_BOTTOM_THRESHOLD)
    }
    el.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => el.removeEventListener('scroll', handleScroll)
  }, [empty, virtual])

  // 全局点击 / ESC 关闭菜单
  useEffect(() => {
    if (!menu) return
    const previousFocus = document.activeElement
    menuRef.current
      ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
      ?.focus({ preventScroll: true })
    const onGlobal = (e: MouseEvent) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target))
        return
      setMenu(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return
      if (e.key === 'Tab') {
        setMenu(null)
        return
      }
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setMenu(null)
      if (previousFocus instanceof HTMLElement)
        previousFocus.focus({ preventScroll: true })
    }
    window.addEventListener('click', onGlobal, true)
    window.addEventListener('contextmenu', onGlobal, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('click', onGlobal, true)
      window.removeEventListener('contextmenu', onGlobal, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [menu])

  // 如果没有消息，显示提示
  if (message.length === 0) {
    return (
      <section className="flex-1 flex flex-col overflow-y-auto scrollbar">
        <div className="flex-1 flex items-center justify-center text-(--theme-text-muted)">
          <p>暂无消息，开始聊天吧！</p>
        </div>
      </section>
    )
  }

  const renderMessage = (item: MessageItem) => {
    const key = `${item.UserId}:${item.CreateAt}`
    const selected = selectedKeys.includes(key)
    return (
      <div
        key={buildMessageKey(item)}
        data-message-row
        tabIndex={item === message.at(-1) ? 0 : -1}
        aria-haspopup="menu"
        onKeyDown={event => {
          if (
            event.target !== event.currentTarget ||
            event.nativeEvent.isComposing
          )
            return
          if (
            event.key === 'ContextMenu' ||
            (event.shiftKey && event.key === 'F10')
          ) {
            event.preventDefault()
            event.stopPropagation()
            const rect = event.currentTarget.getBoundingClientRect()
            setMenu({ x: rect.left + 12, y: rect.top + 12, item })
          } else if (selectMode && event.key === ' ') {
            event.preventDefault()
            onDelete(item)
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            const rows = Array.from(
              MessageWindowRef.current?.querySelectorAll<HTMLElement>(
                '[data-message-row]'
              ) ?? []
            )
            const next =
              rows[
                rows.indexOf(event.currentTarget) +
                  (event.key === 'ArrowUp' ? -1 : 1)
              ]
            if (next) {
              event.preventDefault()
              next.focus()
            }
          }
        }}
        className={selected ? 'ring-2 ' : ''}
        onClick={e => {
          if (!selectMode) return
          e.stopPropagation()
          e.preventDefault()
          onDelete(item)
        }}
        onContextMenu={e => {
          e.preventDefault()
          e.stopPropagation()
          setMenu({ x: e.clientX, y: e.clientY, item })
        }}
      >
        <MessageRow
          item={item}
          isOwnMessage={UserId === item.UserId}
          onDelete={onDelete}
          onSend={onSend}
          onInput={onInput}
          onButtonClick={(bid, bdata) => onButtonClick?.(item, bid, bdata)}
          onReact={emoji => onReact?.(item, emoji)}
          currentUserId={UserId}
          selectMode={selectMode}
          selected={selected}
        />
      </div>
    )
  }
  return (
    <section
      ref={MessageWindowRef}
      aria-label="测试消息列表"
      className={
        virtual
          ? 'flex-1 flex flex-col overflow-y-hidden'
          : 'flex-1 flex flex-col overflow-y-auto scrollbar'
      }
    >
      {virtual ? (
        <VirtualizedList
          className="flex-1 overflow-y-auto relative px-3 py-2"
          items={message}
          estimateHeight={80}
          followEnd={stickBottom}
          onNearEndChange={setStickBottom}
          itemKey={item => buildMessageKey(item)}
          render={renderMessage}
        />
      ) : (
        <section className="flex-1 px-3 py-2 flex gap-4 flex-col">
          {message.map(renderMessage)}
        </section>
      )}
      {menu && menu.item && (
        <div
          ref={menuRef}
          className="workbench-tools-menu workbench-side-submenu fixed"
          style={menuStyle}
          role="menu"
          onKeyDown={navigateMenu}
          aria-label="消息操作"
        >
          {selectMode ? (
            <>
              <button
                role="menuitem"
                tabIndex={-1}
                type="button"
                className="workbench-action-item"
                data-destructive
                disabled={!selectedKeys.length}
                onClick={() => {
                  if (!selectedKeys.length) return
                  onBulkDeleteSelected && onBulkDeleteSelected()
                  // reducer 中已关闭选择模式
                  setMenu(null)
                }}
              >
                <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                删除({selectedKeys.length})
              </button>
              <button
                role="menuitem"
                tabIndex={-1}
                type="button"
                className="workbench-action-item"
                onClick={() => {
                  onExitSelectMode && onExitSelectMode()
                  setMenu(null)
                }}
              >
                <X className="size-4 shrink-0" aria-hidden="true" />
                关闭
              </button>
            </>
          ) : (
            <>
              <button
                role="menuitem"
                tabIndex={-1}
                type="button"
                className="workbench-action-item"
                data-destructive
                onClick={() => {
                  if (onConfirmDelete) onConfirmDelete(menu.item!)
                  else onDelete(menu.item!)
                  setMenu(null)
                }}
              >
                <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                删除
              </button>
              {onRecall && (
                <button
                  role="menuitem"
                  tabIndex={-1}
                  type="button"
                  className="workbench-action-item"
                  data-destructive
                  onClick={() => {
                    onRecall(menu.item!)
                    setMenu(null)
                  }}
                >
                  <Undo2 className="size-4 shrink-0" aria-hidden="true" />
                  撤回
                </button>
              )}
              {onEdit && UserId === menu.item?.UserId && (
                <button
                  role="menuitem"
                  tabIndex={-1}
                  type="button"
                  className="workbench-action-item"
                  onClick={() => {
                    onEdit(menu.item!)
                    setMenu(null)
                  }}
                >
                  <Pencil className="size-4 shrink-0" aria-hidden="true" />
                  编辑
                </button>
              )}
              <button
                role="menuitem"
                tabIndex={-1}
                type="button"
                className="workbench-action-item"
                onClick={() => {
                  onEnterSelectMode && onEnterSelectMode(menu.item!)
                  setMenu(null)
                }}
              >
                <ListChecks className="size-4 shrink-0" aria-hidden="true" />
                多选
              </button>
              {onInspect && (
                <button
                  role="menuitem"
                  tabIndex={-1}
                  type="button"
                  className="workbench-action-item"
                  onClick={() => {
                    onInspect(menu.item!)
                    setMenu(null)
                  }}
                >
                  <Code2 className="size-4 shrink-0" aria-hidden="true" />
                  查看结构
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

export default MessageWindow
