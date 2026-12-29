import { TextArea } from './ui/fields'
import { useEffect, useId, useRef, useState } from 'react'
import { FileImage, History, Paperclip, Send, X } from './icons'
import { useViewportPopoverPosition } from '../hooks/useViewportPopoverPosition'
import { type QQ9ShellProps } from './chatMessageUtils'

export function QQ9Composer({
  currentConversation,
  currentScope,
  isQQ,
  state,
  text,
  setText,
  contacts,
  attachment,
  setAttachment,
  attachmentInput,
  send,
  openHistory
}: Pick<
  QQ9ShellProps,
  | 'currentConversation'
  | 'currentScope'
  | 'isQQ'
  | 'state'
  | 'text'
  | 'setText'
  | 'contacts'
  | 'attachment'
  | 'setAttachment'
  | 'attachmentInput'
  | 'send'
> & { openHistory: () => void }) {
  const mentionID = useId()
  const [mentionIndex, setMentionIndex] = useState(0)
  const [mentionOpen, setMentionOpen] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const mentionMenuRef = useRef<HTMLDivElement | null>(null)
  const canMention = currentScope === 'group'
  const mentionQuery = text.match(/(?:^|\s)@([^\s@]*)$/)?.[1] || ''
  const mentionCandidates = (canMention ? contacts : [])
    .filter(contact =>
      contact.label.toLowerCase().includes(mentionQuery.toLowerCase())
    )
    .slice(0, 8)
  const activeMention = Math.min(mentionIndex, mentionCandidates.length - 1)
  const selectMention = (label: string) => {
    const prefix = text.replace(/(?:^|\s)@[^\s@]*$/, match =>
      match.slice(0, match.indexOf('@'))
    )
    setText(
      prefix + (prefix && !/\s$/.test(prefix) ? ' ' : '') + '@' + label + ' '
    )
    setMentionOpen(false)
    textareaRef.current?.focus()
  }
  useEffect(() => {
    if (mentionOpen && activeMention >= 0)
      document
        .getElementById(`${mentionID}-${activeMention}`)
        ?.scrollIntoView({ block: 'nearest' })
  }, [mentionOpen, activeMention, mentionID])
  const mentionMenuStyle = useViewportPopoverPosition({
    anchor: mentionOpen
      ? (textareaRef.current?.getBoundingClientRect() ?? null)
      : null,
    open: mentionOpen,
    placement: 'top',
    popoverRef: mentionMenuRef
  })
  useEffect(() => {
    setMentionOpen(false)
    setMentionIndex(0)
  }, [canMention, currentConversation?.id])
  if (!currentConversation)
    return (
      <footer className="border-t border-(--theme-border-default) p-3.5 text-[11px] text-(--theme-text-muted)">
        全局能力不会伪造 QQ 会话上下文。
      </footer>
    )
  return (
    <footer className="relative z-10 shrink-0 overflow-visible bg-(--theme-surface-page)   px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
      {attachment && (
        <div className="mb-1.5 flex items-center gap-1.5 rounded-md border border-(--theme-border-subtle) bg-(--theme-surface-raised) px-2 py-1 text-[11px]">
          <Paperclip className="size-3.5" />
          <span className="flex-1 truncate">{attachment.name}</span>
          <button
            className="border-0 bg-transparent"
            onClick={() => setAttachment(null)}
            aria-label="移除附件"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      <div className="relative rounded-xl border border-(--theme-border-default) bg-(--theme-surface-input) p-2 shadow-[0_1px_2px_var(--theme-shadow-soft)] transition focus-within:border-(--theme-accent-soft-border) focus-within:ring-2 focus-within:ring-(--theme-accent-soft)">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            {canMention ? (
              <button
                className="inline-flex size-7 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) hover:text-(--theme-accent-text) disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => {
                  setMentionIndex(0)
                  setMentionOpen(value => !value)
                  textareaRef.current?.focus()
                }}
                aria-expanded={mentionOpen}
                onMouseDown={event => event.preventDefault()}
                title="提及成员"
                aria-label="提及成员"
              >
                <span className="text-base leading-none">@</span>
              </button>
            ) : null}
            <input
              ref={attachmentInput}
              className="hidden"
              type="file"
              onChange={event => setAttachment(event.target.files?.[0] || null)}
            />
            <button
              className="inline-flex size-7 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) hover:text-(--theme-accent-text)"
              title="图片或文件"
              aria-label="添加图片或文件"
              onClick={() => attachmentInput.current?.click()}
            >
              <FileImage className="size-4" />
            </button>
            <button
              className="inline-flex size-7 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) hover:text-(--theme-accent-text)"
              title="添加附件"
              aria-label="添加附件"
              onClick={() => attachmentInput.current?.click()}
            >
              <Paperclip className="size-4" />
            </button>
          </div>
          <button
            className="inline-flex size-7 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) hover:text-(--theme-accent-text)"
            onClick={openHistory}
            title="聊天记录"
            aria-label="查看聊天记录"
          >
            <History className="size-4" />
          </button>
        </div>
        <TextArea
          ref={textareaRef}
          className="qq9-text-input mt-1.5 block h-18 min-h-12 max-h-30 box-border w-full max-w-full resize-none px-2 py-2 text-(--theme-text-primary) disabled:cursor-not-allowed disabled:opacity-55"
          value={text}
          disabled={!isQQ || state !== 'connected'}
          aria-label="消息内容"
          aria-describedby={`${mentionID}-help`}
          aria-controls={mentionOpen ? mentionID : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            mentionOpen && activeMention >= 0
              ? `${mentionID}-${activeMention}`
              : undefined
          }
          onBlur={() => setMentionOpen(false)}
          onChange={event => {
            setText(event.target.value)
            setMentionIndex(0)
            setMentionOpen(
              canMention && /(?:^|\s)@[^\s@]*$/.test(event.target.value)
            )
          }}
          onKeyDown={event => {
            if (
              event.nativeEvent.isComposing ||
              event.nativeEvent.keyCode === 229
            )
              return
            if (mentionOpen && !event.shiftKey) {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setMentionOpen(false)
                return
              }
              if (
                mentionCandidates.length &&
                ['ArrowDown', 'ArrowUp'].includes(event.key)
              ) {
                event.preventDefault()
                setMentionIndex(
                  (activeMention +
                    (event.key === 'ArrowDown' ? 1 : -1) +
                    mentionCandidates.length) %
                    mentionCandidates.length
                )
                return
              }
              if (event.key === 'Enter') {
                event.preventDefault()
                if (activeMention >= 0)
                  selectMention(mentionCandidates[activeMention].label)
                else setMentionOpen(false)
                return
              }
            }
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              void send()
            }
          }}
        />
        {canMention && mentionOpen && (
          <div
            ref={mentionMenuRef}
            id={mentionID}
            aria-label="提及成员"
            className="workbench-tools-menu workbench-settings-menu qq9-mention-menu absolute overflow-auto"
            role="listbox"
            style={mentionMenuStyle}
          >
            {mentionCandidates.map((contact, index) => (
              <button
                key={contact.id}
                id={`${mentionID}-${index}`}
                role="option"
                tabIndex={-1}
                aria-selected={index === activeMention}
                className="workbench-action-item aria-selected:bg-(--theme-surface-active)"
                onMouseDown={event => event.preventDefault()}
                onClick={() => selectMention(contact.label)}
              >
                <span className="qq9-avatar">
                  {contact.avatar ? (
                    <img src={contact.avatar} alt="" />
                  ) : (
                    contact.label.slice(0, 1)
                  )}
                </span>
                <span className="min-w-0 truncate">{contact.label}</span>
              </button>
            ))}
            {!mentionCandidates.length && (
              <p>暂无可提及成员；群成员会自动读取。</p>
            )}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-(--theme-border-subtle) pt-2">
          <small
            id={`${mentionID}-help`}
            className="text-[10px] text-(--theme-text-muted)"
          >
            Enter 发送 · Shift + Enter 换行
          </small>
          <button
            className="inline-flex items-center gap-1 rounded-md border-0 bg-(--theme-accent) px-2.5 py-1.5 text-xs text-(--theme-accent-contrast) disabled:cursor-not-allowed disabled:opacity-45"
            disabled={
              !isQQ || (!text.trim() && !attachment) || state !== 'connected'
            }
            onClick={() => void send()}
            aria-label="发送消息"
          >
            <Send className="size-4" />
            发送
          </button>
        </div>
      </div>
    </footer>
  )
}
