import { Bell, Heart, Trash2 } from './icons'
import { type QQContact, type QQFavorite, type QQSpace } from './qqChatStorage'
import {
  type Conversation,
  type SystemNotification,
  type ToolRecord,
  makeSpaceConversation,
  scopeName,
  formatTime
} from './chatMessageUtils'

export function QQ9Audit({
  tools,
  clear
}: {
  tools: ToolRecord[]
  clear: () => void
}) {
  return (
    <div className="min-h-0 overflow-auto px-2 py-3">
      <header className="mb-2.5 flex items-center justify-between text-[11px] text-(--theme-text-muted)">
        <span>本机记录 · 30 天</span>
        <button
          className="inline-flex items-center gap-1 border-0 bg-transparent text-[11px] text-(--theme-danger-text)"
          onClick={clear}
        >
          <Trash2 />
          清除
        </button>
      </header>
      {tools.length ? (
        tools.map(item => (
          <article
            className="mb-2 rounded-md border border-(--theme-border-default) bg-(--theme-surface-raised) p-2 text-[10px]"
            key={item.id}
          >
            <header className="flex justify-between gap-1.5">
              <b className="truncate">{item.action}</b>
              <span
                className={
                  item.state === 'success'
                    ? 'text-(--theme-success-text)'
                    : item.state === 'warning'
                      ? 'text-(--theme-warning-text)'
                      : 'text-(--theme-danger-text)'
                }
              >
                {item.state === 'success'
                  ? '成功'
                  : item.state === 'warning'
                    ? '警告'
                    : item.state === 'timeout'
                      ? '超时'
                      : '失败'}
              </span>
            </header>
            <p className="my-1 text-(--theme-text-muted)">{item.target}</p>
            <small className="block truncate text-(--theme-text-muted)">
              {item.summary} · {new Date(item.at).toLocaleString()}
            </small>
          </article>
        ))
      ) : (
        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
          操作结果会在这里以脱敏摘要保留。
        </p>
      )}
    </div>
  )
}

export function QQ9Notifications({
  notifications,
  clearNotifications,
  reconnect
}: {
  notifications: SystemNotification[]
  clearNotifications: () => void
  reconnect: () => void
}) {
  return (
    <div className="h-full min-h-0 overflow-auto px-1 py-3">
      <header className="mb-2 flex items-center justify-between px-1 text-[11px] text-(--theme-text-muted)">
        <span>
          {notifications.length
            ? `${notifications.length} 条系统通知`
            : '暂无系统通知'}
        </span>
        {notifications.length ? (
          <button
            className="rounded-md border-0 bg-transparent px-1.5 py-1 text-[11px] text-(--theme-text-muted) hover:bg-(--theme-surface-hover) hover:text-(--theme-text-primary)"
            onClick={clearNotifications}
          >
            全部清除
          </button>
        ) : null}
      </header>
      {notifications.map(notification => (
        <article
          className="mb-1.5 rounded-lg border border-(--theme-border-subtle) bg-(--theme-surface-raised) px-2.5 py-2"
          key={notification.id}
        >
          <header className="flex items-center gap-2">
            <Bell className="size-3.5 shrink-0 text-(--theme-text-muted)" />
            <b
              className="min-w-0 flex-1 truncate text-xs"
              title={notification.title}
            >
              {notification.title}
            </b>
            <time className="shrink-0 text-[10px] text-(--theme-text-muted)">
              {formatTime(notification.createdAt)}
            </time>
          </header>
          <p className="mt-1 mb-0 text-[11px] leading-relaxed text-(--theme-text-muted)">
            {notification.message}
          </p>
          {notification.title === 'QQ Bot 当前未连接' ? (
            <button
              className="mt-2 rounded-md border border-(--theme-border-default) bg-transparent px-1.5 py-1 text-[10px] text-(--theme-accent-text) hover:bg-(--theme-surface-hover)"
              onClick={reconnect}
            >
              重新连接
            </button>
          ) : null}
        </article>
      ))}
      {!notifications.length ? (
        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
          连接状态和发送失败等系统提醒会显示在这里。
        </p>
      ) : null}
    </div>
  )
}

export function QQ9Contacts({
  contacts,
  search,
  openConversation
}: {
  contacts: QQContact[]
  search: string
  openConversation: (contact: QQContact) => void
}) {
  return (
    <div className="h-full min-h-0 overflow-auto px-1 py-3">
      {contacts
        .filter(item => item.label.toLowerCase().includes(search.toLowerCase()))
        .map(item => (
          <button
            className="flex w-full items-center gap-2 rounded-lg border-0 bg-transparent px-1 py-2 text-left hover:bg-(--theme-surface-hover)"
            key={item.id}
            onClick={() => openConversation(item)}
            title={`打开与 ${item.label} 的私聊`}
          >
            <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-(--theme-border-default) bg-(--theme-surface-active) text-[13px] font-bold text-(--theme-text-secondary) [&_img]:size-full [&_img]:object-cover">
              {item.avatar ? (
                <img src={item.avatar} alt="" />
              ) : (
                item.label.slice(0, 1)
              )}
            </span>
            <div className="min-w-0 flex-1">
              <b className="block truncate text-xs" title={item.label}>
                {item.label}
              </b>
              <small className="mt-0.5 block truncate text-[10px] text-(--theme-text-muted)">
                {item.source === 'private'
                  ? '历史私聊'
                  : item.source === 'member'
                    ? '已读取群成员'
                    : '当前会话用户'}
              </small>
            </div>
          </button>
        ))}
      {!contacts.length && (
        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
          不会伪造平台联系人。消息或已读取成员资料会逐步建立本机列表。
        </p>
      )}
    </div>
  )
}

export function QQ9Spaces({
  conversations,
  spaces,
  search,
  selectConversation,
  openConversation
}: {
  conversations: Conversation[]
  spaces: QQSpace[]
  search: string
  selectConversation: (id: string) => void
  openConversation: (space: QQSpace) => void
}) {
  const known = new Map(
    conversations.filter(item => !item.private).map(item => [item.id, item])
  )
  const rows = spaces.filter(item =>
    item.label.toLowerCase().includes(search.toLowerCase())
  )
  return (
    <div className="h-full min-h-0 overflow-auto px-1 py-3">
      {rows.map(item => {
        const conversation = known.get(makeSpaceConversation(item).id)
        return (
          <button
            className="flex w-full items-center gap-2 rounded-lg border-0 bg-transparent px-1 py-2 text-left hover:bg-(--theme-surface-hover)"
            key={item.id}
            onClick={() =>
              conversation
                ? selectConversation(conversation.id)
                : openConversation(item)
            }
            title={
              conversation ? '进入已加载会话' : '打开会话并创建本机发送上下文'
            }
          >
            <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-(--theme-border-default) bg-(--theme-surface-active) text-[13px] font-bold text-(--theme-text-secondary) [&_img]:size-full [&_img]:object-cover">
              {item.avatar ? (
                <img src={item.avatar} alt="" />
              ) : (
                item.label.slice(0, 1)
              )}
            </span>
            <div className="min-w-0 flex-1">
              <b className="block truncate text-xs" title={item.label}>
                {item.label}
              </b>
              <small
                className="mt-0.5 block truncate text-[10px] text-(--theme-text-muted)"
                title={`${scopeName(item.scope)} · ${conversation ? '进入会话' : '打开会话'}`}
              >
                {scopeName(item.scope)} ·{' '}
                {conversation ? '进入会话' : '打开会话'}
              </small>
            </div>
          </button>
        )
      })}
      {!rows.length && (
        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
          正在自动读取群与频道；若 QQ Bot
          未返回目录，收到消息后也会自动建立会话。
        </p>
      )}
    </div>
  )
}

export function QQ9Favorites({
  favorites,
  selectConversation
}: {
  favorites: QQFavorite[]
  selectConversation: (id: string) => void
}) {
  return (
    <div className="h-full min-h-0 overflow-auto px-1 py-3">
      {favorites.map(item => (
        <button
          className="flex w-full items-center gap-2 rounded-lg border-0 bg-transparent px-1 py-2 text-left hover:bg-(--theme-surface-hover)"
          key={item.id}
          onClick={() => selectConversation(item.conversationId)}
        >
          <Heart className="size-4 text-rose-500" />
          <div className="min-w-0 flex-1">
            <b className="block truncate text-xs" title={item.text}>
              {item.text}
            </b>
            <small className="mt-0.5 block text-[10px] text-(--theme-text-muted)">
              {new Date(item.createdAt).toLocaleDateString()}
            </small>
          </div>
        </button>
      ))}
      {!favorites.length && (
        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
          在消息气泡下点击心形图标即可收藏。
        </p>
      )}
    </div>
  )
}
