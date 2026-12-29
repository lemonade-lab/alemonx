import { navigateMenu } from './ui/menuNavigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AtSign,
  Bot,
  ContactRound,
  Copy,
  FileImage,
  Heart,
  MessageCircle,
  Paperclip,
  Pin,
  ThumbsUp,
  Undo2
} from './icons'
import { type QQContact } from './qqChatStorage'
import { QQArkCardSegment } from './QQArkCard'
import { QQFaceSegment } from './QQFace'
import { useViewportPopoverPosition } from '../hooks/useViewportPopoverPosition'
import {
  qqImageFailureAttempts,
  recordQQImageFailure,
  type QQArkCard,
  type QQMessageSegment as Segment
} from './qqMessageMedia'
import {
  type LiveEvent,
  type MessageDecoration,
  normalizeImageSource,
  imageSourceFromValue,
  fileDisplayName,
  segmentPlainText,
  eventText,
  messageSegments,
  hasSelectedTextIn,
  qqTarget,
  contactFromEvent,
  type QQIdentity,
  writeClipboardText,
  formatTime
} from './chatMessageUtils'

export function QQ9Message({
  event,
  mine,
  botIdentity,
  isQQ,
  favorite,
  onFavorite,
  onDelete,
  decoration,
  onDecorate,
  onOpenDirect,
  onMention,
  onReadProfile
}: {
  event: LiveEvent
  mine: boolean
  botIdentity: QQIdentity
  isQQ: boolean
  favorite: boolean
  onFavorite: () => void
  onDelete: () => void
  decoration?: MessageDecoration
  onDecorate: (
    action:
      'message.pin' | 'message.unpin' | 'reaction.add' | 'reaction.remove',
    emoji?: string
  ) => void
  onOpenDirect: (contact: QQContact) => void
  onMention: (contact: QQContact) => void
  onReadProfile: () => void
}) {
  const articleRef = useRef<HTMLElement | null>(null)
  const avatarButtonRef = useRef<HTMLButtonElement | null>(null)
  const avatarMenuRef = useRef<HTMLDivElement>(null)
  const messageMenuRef = useRef<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false)
  const messageMenuStyle = useViewportPopoverPosition({
    anchor: menuOpen
      ? (articleRef.current?.getBoundingClientRect() ?? null)
      : null,
    open: menuOpen,
    popoverRef: messageMenuRef
  })
  const avatarMenuStyle = useViewportPopoverPosition({
    anchor: avatarMenuOpen
      ? (avatarButtonRef.current?.getBoundingClientRect() ?? null)
      : null,
    open: avatarMenuOpen,
    popoverRef: avatarMenuRef
  })
  const contact = contactFromEvent(event)
  const canDelete =
    isQQ && mine && event.delivery === 'sent' && event.serverMessageID
  const canDecorate =
    isQQ &&
    Boolean(event.serverMessageID) &&
    qqTarget(event.context ?? event).scope === 'channel'
  const sender = mine
    ? { name: botIdentity.name, avatar: botIdentity.avatar }
    : {
        name: event.UserName || event.UserId || '未知用户',
        avatar: event.UserAvatar
      }
  const closeMenus = useCallback(() => {
    setMenuOpen(false)
    setAvatarMenuOpen(false)
  }, [])
  useEffect(() => {
    if (!menuOpen && !avatarMenuOpen) return
    const activeMenu = avatarMenuOpen ? avatarMenuRef : messageMenuRef
    const previousFocus = document.activeElement
    activeMenu.current?.querySelector('button')?.focus({ preventScroll: true })
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !activeMenu.current?.contains(event.target)
      )
        closeMenus()
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      closeMenus()
      if (previousFocus instanceof HTMLElement)
        previousFocus.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onEscape)
    }
  }, [avatarMenuOpen, closeMenus, menuOpen])
  const copyMessage = () => {
    const value = eventText(event)
    if (value) void writeClipboardText(value)
    closeMenus()
  }
  const segments = messageSegments(event)
  const arkCardOnly = segments.length === 1 && segments[0]?.type === 'ArkCard'
  return (
    <article
      ref={articleRef}
      className={`relative mb-4.5 flex max-w-[82%] items-start gap-2 select-text ${mine ? 'ml-auto flex-row-reverse' : ''}`}
      onContextMenu={contextEvent => {
        if (hasSelectedTextIn(articleRef.current)) return
        contextEvent.preventDefault()
        setMenuOpen(true)
        setAvatarMenuOpen(false)
      }}
    >
      <button
        ref={avatarButtonRef}
        className="relative inline-flex size-7.5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--theme-border-default) bg-(--theme-surface-active) text-[13px] font-bold text-(--theme-text-secondary) [&_img]:size-full [&_img]:object-cover"
        disabled={!contact}
        onContextMenu={contextEvent => {
          contextEvent.preventDefault()
          contextEvent.stopPropagation()
          setMenuOpen(false)
          setAvatarMenuOpen(true)
        }}
        onClick={() => contact && onOpenDirect(contact)}
        aria-label={contact ? `打开与 ${contact.label} 的私聊` : '头像'}
        title={contact ? `打开与 ${contact.label} 的私聊` : undefined}
      >
        {sender.avatar ? (
          <img src={sender.avatar} alt="" />
        ) : mine ? (
          <Bot className="size-4" aria-hidden="true" />
        ) : (
          sender.name.slice(0, 1)
        )}
      </button>
      {avatarMenuOpen && contact ? (
        <div
          ref={avatarMenuRef}
          className="workbench-tools-menu fixed overflow-auto"
          role="menu"
          onKeyDown={navigateMenu}
          aria-label="联系人操作"
          style={avatarMenuStyle}
          onClick={menuEvent => menuEvent.stopPropagation()}
        >
          <button
            className="workbench-action-item"
            onClick={() => {
              onMention(contact)
              closeMenus()
            }}
          >
            <AtSign className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate" title={contact.label}>
              提及 @{contact.label}
            </span>
          </button>
          <button
            className="workbench-action-item"
            onClick={() => {
              onOpenDirect(contact)
              closeMenus()
            }}
          >
            <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
            打开私聊
          </button>
          <button
            className="workbench-action-item"
            onClick={() => {
              onReadProfile()
              closeMenus()
            }}
          >
            <ContactRound className="size-4 shrink-0" aria-hidden="true" />
            读取完整资料
          </button>
        </div>
      ) : null}
      <div className="min-w-0">
        <header
          className={`mb-1 flex items-baseline gap-1.5 ${mine ? 'flex-row-reverse' : ''}`}
        >
          <b className="text-[11px] font-medium">{sender.name}</b>
          <time className="text-[10px] text-(--theme-text-muted)">
            {formatTime(event.CreateAt)}
          </time>
        </header>
        <div
          onContextMenu={contextEvent => {
            if (hasSelectedTextIn(articleRef.current)) return
            contextEvent.preventDefault()
            setMenuOpen(true)
            setAvatarMenuOpen(false)
          }}
          className={
            arkCardOnly
              ? 'text-[length:inherit] leading-relaxed'
              : `border border-(--theme-border-default) px-3 py-2 text-[length:inherit] leading-relaxed shadow-[0_1px_2px_var(--theme-shadow-soft)] ${mine ? 'rounded-[11px_5px_11px_11px] border-(--theme-accent-soft-border) bg-(--theme-accent-soft) text-(--theme-accent-soft-text)' : 'rounded-[5px_11px_11px_11px] bg-(--theme-surface-panel)'}`
          }
        >
          <div className="m-0 wrap-anywhere whitespace-pre-wrap">
            {segments.length
              ? segments.map((segment, index) => (
                  <QQ9Segment segment={segment} key={index} />
                ))
              : '（非文本消息）'}
          </div>
        </div>
        {decoration?.pinned ? (
          <span className="qq9-message-badge">已设为精华</span>
        ) : null}
        {decoration?.reactions?.map(emoji => (
          <button
            className="qq9-reaction-chip"
            key={emoji}
            onClick={() => onDecorate('reaction.remove', emoji)}
            title="移除表态"
          >
            {emoji}
          </button>
        ))}
        {menuOpen ? (
          <div
            ref={messageMenuRef}
            className="workbench-tools-menu fixed overflow-auto"
            role="menu"
            onKeyDown={navigateMenu}
            aria-label="消息操作"
            style={messageMenuStyle}
          >
            <button className="workbench-action-item" onClick={copyMessage}>
              <Copy className="size-4 shrink-0" aria-hidden="true" />
              复制消息
            </button>
            <button
              className="workbench-action-item"
              onClick={() => {
                onFavorite()
                closeMenus()
              }}
            >
              <Heart className="size-4 shrink-0" aria-hidden="true" />
              {favorite ? '取消收藏' : '收藏消息'}
            </button>
            {canDecorate ? (
              <>
                <button
                  className="workbench-action-item"
                  onClick={() => {
                    onDecorate('reaction.add', '👍')
                    closeMenus()
                  }}
                >
                  <ThumbsUp className="size-4 shrink-0" aria-hidden="true" />
                  添加 👍 表态
                </button>
                <button
                  className="workbench-action-item"
                  onClick={() => {
                    onDecorate(
                      decoration?.pinned ? 'message.unpin' : 'message.pin'
                    )
                    closeMenus()
                  }}
                >
                  <Pin className="size-4 shrink-0" aria-hidden="true" />
                  {decoration?.pinned ? '取消精华' : '设为精华'}
                </button>
              </>
            ) : null}
            {canDelete ? (
              <button
                className="workbench-action-item"
                data-destructive
                onClick={() => {
                  onDelete()
                  closeMenus()
                }}
              >
                <Undo2 className="size-4 shrink-0" aria-hidden="true" />
                撤回消息
              </button>
            ) : null}
          </div>
        ) : null}
        <footer
          className={`mt-0.5 flex min-h-4 items-center gap-1 text-[10px] text-(--theme-text-muted) ${mine ? 'justify-end' : ''}`}
        >
          {mine ? (
            <span>
              {event.delivery === 'failed'
                ? '发送失败'
                : event.delivery === 'sending'
                  ? '发送中…'
                  : '已发送'}
            </span>
          ) : null}
          <button
            className="inline-flex size-8 items-center justify-center rounded border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) focus-visible:ring-2 focus-visible:ring-(--theme-accent)"
            onClick={onFavorite}
            title={favorite ? '取消收藏' : '收藏消息'}
            aria-label={favorite ? '取消收藏消息' : '收藏消息'}
          >
            <Heart
              className={`size-3.5 ${favorite ? 'fill-current text-rose-500' : ''}`}
            />
          </button>
          {isQQ &&
          mine &&
          event.delivery === 'sent' &&
          event.serverMessageID ? (
            <button
              className="inline-flex size-8 items-center justify-center rounded border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) focus-visible:ring-2 focus-visible:ring-(--theme-accent)"
              onClick={onDelete}
              title="撤回消息"
              aria-label="撤回消息"
            >
              <Undo2 className="size-3.5" />
            </button>
          ) : null}
        </footer>
      </div>
    </article>
  )
}

function QQ9Segment({ segment }: { segment: Segment }) {
  if (segment.type === 'Text') return <span>{String(segment.value ?? '')}</span>
  if (segment.type === 'Mention')
    return (
      <mark className="qq9-mention-chip">
        @
        {String(
          (segment as Segment & { options?: { name?: string } }).options
            ?.name ||
            segment.value ||
            '成员'
        )}
      </mark>
    )
  if (segment.type === 'Face') return <QQFaceSegment value={segment.value} />
  if (segment.type === 'ArkCard')
    return (
      <QQArkCardSegment
        card={segment.value as QQArkCard}
        resolveImageSource={normalizeImageSource}
      />
    )
  if (segment.type === 'Markdown')
    return (
      <span className="my-1 inline-block rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2 py-1 text-[length:inherit]">
        <b className="mr-1 text-[10px] text-(--theme-text-muted)">MD</b>
        {segmentPlainText(segment).replace(/^\[Markdown\]$/, 'Markdown 消息')}
      </span>
    )
  if (segment.type === 'Keyboard')
    return (
      <span className="my-1 inline-flex items-center rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2 py-1 text-[11px] text-(--theme-text-muted)">
        按钮
      </span>
    )
  if (/Image/i.test(segment.type)) return <QQ9ImageSegment segment={segment} />
  if (/File|Video|Audio|Voice|Media/i.test(segment.type))
    return (
      <span className="my-1 inline-flex max-w-full items-center gap-1 rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2 py-1 text-[11px] text-(--theme-text-muted)">
        <Paperclip className="size-3.5 shrink-0" />
        <span className="truncate">{fileDisplayName(segment)}</span>
      </span>
    )
  return <span>{segmentPlainText(segment)}</span>
}

function QQ9ImageSegment({ segment }: { segment: Segment }) {
  const [failure, setFailure] = useState({ source: '', attempts: 0 })
  const source = imageSourceFromValue(segment.value, segment.options)
  const label = fileDisplayName(segment)
  const isQQFace =
    segment.type === 'QQFaceImage' || segment.options?.qqFace === true
  const failureAttempts = qqImageFailureAttempts(failure, source)
  if (source && failureAttempts < 2)
    return (
      <a
        className={
          isQQFace
            ? 'my-0.5 inline-block max-w-full align-middle'
            : 'qq9-image-message my-1 inline-block max-w-full'
        }
        href={source}
        target="_blank"
        rel="noreferrer"
        title={label}
      >
        <img
          key={`${source}:${failureAttempts}`}
          className={
            isQQFace
              ? 'block max-h-24 max-w-24 rounded-md object-contain'
              : undefined
          }
          src={source}
          alt={label}
          loading="lazy"
          decoding="async"
          onLoad={() => {
            if (failureAttempts) setFailure({ source: '', attempts: 0 })
          }}
          onError={() =>
            setFailure(current => recordQQImageFailure(current, source))
          }
        />
      </a>
    )
  const content = source
    ? `${isQQFace ? 'QQ表情' : '图片'}加载失败，点击重试`
    : label
  const body = (
    <>
      <FileImage className="size-3.5 shrink-0" />
      <span className="truncate">{content}</span>
    </>
  )
  if (source)
    return (
      <a
        className="qq9-image-fallback my-1 inline-flex max-w-full items-center gap-1 rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2 py-1 text-[11px] text-(--theme-text-muted)"
        href={source}
        target="_blank"
        rel="noreferrer"
        title={label}
        onClick={() => setFailure({ source: '', attempts: 0 })}
      >
        {body}
      </a>
    )
  return (
    <span className="my-1 inline-flex max-w-full items-center gap-1 rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-panel) px-2 py-1 text-[11px] text-(--theme-text-muted)">
      {body}
    </span>
  )
}
