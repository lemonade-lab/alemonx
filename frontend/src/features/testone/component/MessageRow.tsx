import { Button } from '../../../components/Button'
import MessageBubble from '@testone/component/MessageBubble'
import { MessageItem } from '@testone/typing'
import classNames from 'classnames'

type MessageRowProps = {
  item: MessageItem
  isOwnMessage: boolean
  onDelete: (item: MessageItem) => void
  onSend: (value: string) => void
  onInput: (value: string) => void
  onButtonClick?: (buttonId: string, buttonData: string) => void
  onReact?: (emoji: string) => void
  currentUserId?: string
  selectMode?: boolean
  selected?: boolean
}

// 单个消息行组件
const MessageRow = ({
  item,
  isOwnMessage,
  onDelete,
  onSend,
  onInput,
  onButtonClick,
  onReact,
  currentUserId,
  selectMode = false,
  selected = false
}: MessageRowProps) => {
  return (
    <div
      className={classNames('flex gap-1 ', {
        'ml-auto flex-row-reverse': isOwnMessage,
        'mr-auto': !isOwnMessage,
        'opacity-80': selectMode,
        'pb-3 pt-2 px-2': selectMode && selected
      })}
    >
      {selectMode && (
        <Button
          variant="unstyled"
          aria-pressed={selected}
          aria-label={`选择 ${item.UserName} 的消息`}
          onClick={e => {
            e.stopPropagation()
            e.preventDefault()
            onDelete(item)
          }}
          className={classNames(
            'w-5 h-5 mt-3 rounded border flex items-center justify-center cursor-pointer select-none',
            selected
              ? 'bg-(--theme-accent) border-transparent text-(--theme-accent-contrast)'
              : 'border-transparent bg-(--theme-control-track) text-transparent'
          )}
        >
          ✓
        </Button>
      )}
      {/* 用户头像 */}
      {item.UserAvatar ? (
        <img
          className="size-12 rounded-full"
          src={item.UserAvatar}
          alt="用户头像"
        />
      ) : (
        <div className="size-12 rounded-full bg-(--theme-surface-raised) flex items-center justify-center">
          <span className="text-(--theme-text-secondary) text-sm">用户</span>
        </div>
      )}

      {/* 消息气泡 */}
      <MessageBubble
        data={item.data}
        onSend={onSend}
        onInput={onInput}
        onButtonClick={onButtonClick}
        reactions={item.reactions}
        onReact={onReact}
        currentUserId={currentUserId}
        createAt={item.CreateAt}
      />
    </div>
  )
}
export default MessageRow
