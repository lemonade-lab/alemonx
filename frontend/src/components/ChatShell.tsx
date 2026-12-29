import { TextInput } from './ui/fields'
import { RefreshButton } from './RefreshButton'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Bot,
  Bell,
  ContactRound,
  Heart,
  Menu,
  MessageCircle,
  Search,
  Settings2,
  UsersRound,
  Wrench,
  X
} from './icons'
import { qqConversationAvatarSource } from './qqChatDirectory'
import { QQ9Composer } from './ChatComposer'
import { QQ9Settings } from './ChatSettings'
import { QQ9Profile, CopyableText, ProfileRows } from './ChatProfile'
import {
  QQ9Audit,
  QQ9Notifications,
  QQ9Contacts,
  QQ9Spaces,
  QQ9Favorites
} from './ChatActivity'
import { QQ9Message } from './ChatMessage'
import { QQ9Tools } from './ChatTools'
import {
  isCompactLiveChat,
  type LiveEvent,
  normalizeImageSource,
  eventText,
  qqTarget,
  isBotMessage,
  scopeName,
  type QQ9ShellProps,
  formatTime
} from './chatMessageUtils'

export function QQ9ChatShell(props: QQ9ShellProps) {
  const { rightOpen, setRightOpen } = props
  const [profileOpen, setProfileOpen] = useState(false)
  const [botCardOpen, setBotCardOpen] = useState(false)
  const [conversationInfoOpen, setConversationInfoOpen] = useState(false)
  const [wideProfile, setWideProfile] = useState(false)
  const chatShell = useRef<HTMLDivElement | null>(null)
  const messageViewport = useRef<HTMLElement | null>(null)
  const followNewest = useRef(true)
  const [readingHistory, setReadingHistory] = useState(false)
  const latest = props.messages.at(-1)
  const conversationID = props.currentConversation?.id
  const hasConversationProfile = ['group', 'channel'].includes(
    props.currentScope
  )

  // Follow incoming messages only while the reader is still close to the
  // bottom.  Once they scroll into history, preserve that reading position.
  useLayoutEffect(() => {
    const viewport = messageViewport.current
    if (!viewport || !conversationID) return
    viewport.scrollTop = viewport.scrollHeight
    followNewest.current = true
    setReadingHistory(false)
  }, [conversationID])

  useLayoutEffect(() => {
    const viewport = messageViewport.current
    if (!viewport || !conversationID || !followNewest.current) return
    viewport.scrollTop = viewport.scrollHeight
  }, [
    conversationID,
    props.messages.length,
    latest?.MessageId,
    latest?.CreateAt
  ])

  const filteredConversations = props.conversations.filter(item =>
    `${item.label} ${eventText(item.event)}`
      .toLowerCase()
      .includes(props.search.toLowerCase())
  )
  const visibleFavorites = props.favorites.filter(
    item => !item.expiresAt || item.expiresAt > Date.now()
  )
  const primaryNav = [
    ['messages', '消息', MessageCircle],
    ['contacts', '联系人', ContactRound],
    ['spaces', '群/频道', UsersRound],
    ['favorites', '收藏', Heart],
    ['tools', '工具', Wrench]
  ] as const
  const density = props.preferences.density === 'compact' ? 'py-2' : 'py-3'
  const font =
    props.preferences.fontSize === 'small'
      ? 'text-xs'
      : props.preferences.fontSize === 'large'
        ? 'text-base'
        : 'text-sm'
  const favoriteFor = (event: LiveEvent) =>
    props.favorites.some(
      item =>
        item.conversationId === props.currentConversation?.id &&
        item.messageId ===
          (event.MessageId || `${event.CreateAt || 0}:${eventText(event)}`)
    )
  const title = (
    {
      messages: '消息',
      notifications: '通知',
      contacts: '联系人',
      spaces: '群 / 频道',
      favorites: '收藏',
      profile: '会话资料',
      tools: '机器人能力',
      audit: '操作记录',
      settings: '聊天设置'
    } as Record<string, string>
  )[props.activeNav]
  const chooseConversation = (id: string) => {
    props.selectConversation(id)
    setProfileOpen(false)
    if (isCompactLiveChat()) props.setRightOpen(false)
  }
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !rightOpen) return
      setRightOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [rightOpen, setRightOpen])
  useEffect(() => {
    if (!hasConversationProfile) setProfileOpen(false)
  }, [hasConversationProfile])
  useLayoutEffect(() => {
    const shell = chatShell.current
    if (!shell) return
    const update = () => setWideProfile(shell.clientWidth >= 1080)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(shell)
    return () => observer.disconnect()
  }, [])
  const profilePanel = (
    <QQ9Profile
      event={props.currentEvent}
      members={props.members}
      openContact={props.openContactConversation}
      mentionContact={contact =>
        props.setText(
          `${props.text}${props.text && !props.text.endsWith(' ') ? ' ' : ''}@${contact.label} `
        )
      }
    />
  )
  const showProfileDrawer =
    hasConversationProfile && (profileOpen || wideProfile)
  const conversationAvatar = qqConversationAvatarSource(
    props.currentScope,
    normalizeImageSource(props.currentConversation?.avatar),
    normalizeImageSource(props.currentEvent?.ChannelAvatar),
    normalizeImageSource(props.currentEvent?.UserAvatar)
  )
  return (
    <div
      ref={chatShell}
      className={`qq-live-shell qq-live-sidebar-${props.rightOpen ? 'open' : 'closed'} relative grid h-full min-h-0 flex-1 overflow-hidden bg-(--theme-surface-panel) text-(--theme-text-primary) [grid-template-columns:56px_272px_minmax(360px,1fr)] ${props.rightOpen ? '' : '[grid-template-columns:56px_minmax(360px,1fr)]'}`}
      style={
        wideProfile && hasConversationProfile
          ? {
              gridTemplateColumns: props.rightOpen
                ? '56px 272px minmax(0, 1fr) 320px'
                : '56px minmax(0, 1fr) 320px'
            }
          : undefined
      }
    >
      <nav
        className="qq-live-nav relative z-40 flex min-h-0 flex-col items-center gap-3.5 border-r border-(--theme-border-default) bg-(--theme-surface-raised) px-1.5 py-3"
        aria-label="在线聊天导航"
      >
        <div className="grid w-full gap-1.5">
          {primaryNav.map(([id, label, Icon]) => (
            <div key={id} className="relative">
              <button
                className={`flex h-11 w-full flex-col items-center justify-center gap-0.5 rounded-[10px] border-0 bg-transparent text-[9px] text-(--theme-text-muted) transition hover:bg-(--theme-accent-soft) hover:text-(--theme-accent-text) ${props.activeNav === id ? 'bg-(--theme-accent-soft) text-(--theme-accent-text)' : ''}`}
                aria-label={label}
                aria-current={props.activeNav === id ? 'page' : undefined}
                onClick={() => {
                  props.setActiveNav(id)
                  props.setRightOpen(true)
                }}
                title={label}
              >
                <Icon className="size-[19px]" />
                <span>{label}</span>
              </button>
            </div>
          ))}
        </div>
        <div className="mt-auto grid w-full gap-1.5">
          <div className="relative">
            <button
              className={`flex h-10 w-full flex-col items-center justify-center gap-0.5 rounded-[9px] border-0 bg-transparent text-[9px] text-(--theme-text-muted) transition hover:bg-(--theme-accent-soft) hover:text-(--theme-accent-text) ${props.activeNav === 'notifications' ? 'bg-(--theme-accent-soft) text-(--theme-accent-text)' : ''}`}
              aria-label="系统通知"
              aria-current={
                props.activeNav === 'notifications' ? 'page' : undefined
              }
              onClick={() => {
                props.setActiveNav('notifications')
                props.setRightOpen(true)
              }}
              title="系统通知"
            >
              <Bell className="size-[18px]" />
              <span>通知</span>
            </button>
            {props.systemNotifications.length > 0 ? (
              <span
                className="pointer-events-none absolute right-1.5 top-1.5 size-2 rounded-full border-2 border-(--theme-surface-raised) bg-rose-500"
                aria-label={`${props.systemNotifications.length} 条系统通知`}
              />
            ) : null}
          </div>
          <div className="relative justify-self-center">
            <button
              className="inline-flex size-10 items-center justify-center overflow-hidden rounded-full bg-(--theme-surface-active) text-(--theme-text-secondary) transition hover:bg-(--theme-accent-soft) [&_img]:size-full [&_img]:object-cover"
              aria-label="查看当前机器人资料"
              aria-expanded={botCardOpen}
              title={`当前机器人：${props.botIdentity.name}`}
              onClick={() => setBotCardOpen(open => !open)}
            >
              {props.botIdentity.avatar ? (
                <img src={props.botIdentity.avatar} alt="" />
              ) : (
                <Bot className="size-5" aria-hidden="true" />
              )}
            </button>
            <span
              className={`absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-(--theme-surface-raised) ${props.state === 'connected' ? 'bg-emerald-500' : props.state === 'connecting' ? 'animate-pulse bg-amber-500' : 'bg-rose-500'}`}
              role="status"
              aria-label={
                props.state === 'connected'
                  ? 'QQ Bot 已连接'
                  : props.state === 'connecting'
                    ? '正在连接 QQ Bot'
                    : 'QQ Bot 已断开'
              }
              title={
                props.state === 'connected'
                  ? 'QQ Bot 已连接'
                  : props.state === 'connecting'
                    ? '正在连接 QQ Bot'
                    : 'QQ Bot 已断开'
              }
            />
          </div>
          {botCardOpen && (
            <section
              className="absolute bottom-3 left-[calc(100%+8px)] w-60 rounded-xl border border-(--theme-border-strong) bg-(--theme-surface-panel) p-3 shadow-(--theme-shadow-pop)"
              aria-label="当前机器人资料"
            >
              <header className="flex items-center gap-2">
                <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--theme-border-default) bg-(--theme-surface-active) [&_img]:size-full [&_img]:object-cover">
                  {props.botIdentity.avatar ? (
                    <img src={props.botIdentity.avatar} alt="" />
                  ) : (
                    <Bot className="size-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <CopyableText
                    className="text-xs font-bold"
                    value={props.botIdentity.name}
                  />
                  <small className="block text-[10px] text-(--theme-text-muted)">
                    当前 QQ Bot
                  </small>
                </span>
                <button
                  className="inline-flex size-6 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover)"
                  onClick={() => setBotCardOpen(false)}
                  aria-label="关闭机器人资料"
                >
                  <X className="size-3.5" />
                </button>
              </header>
              <div className="mt-2 border-t border-(--theme-border-subtle) pt-2 text-[11px] text-(--theme-text-muted)">
                {props.botProfile.status === 'ready' ? (
                  <ProfileRows data={props.botProfile.data} />
                ) : props.botProfile.status === 'loading' ? (
                  '正在读取机器人资料…'
                ) : (
                  props.botProfile.message || '机器人资料将在连接后自动读取。'
                )}
              </div>
            </section>
          )}
          <button
            className={`flex h-10 w-full flex-col items-center justify-center gap-0.5 rounded-[9px] border-0 bg-transparent text-[9px] text-(--theme-text-muted) transition hover:bg-(--theme-accent-soft) hover:text-(--theme-accent-text) ${props.activeNav === 'settings' ? 'bg-(--theme-accent-soft) text-(--theme-accent-text)' : ''}`}
            aria-label="聊天设置"
            aria-current={props.activeNav === 'settings' ? 'page' : undefined}
            onClick={() => {
              props.setActiveNav('settings')
              props.setRightOpen(true)
            }}
            title="设置"
          >
            <Settings2 className="size-[18px]" />
            <span>设置</span>
          </button>
        </div>
      </nav>
      {props.rightOpen && (
        <button
          className="qq-live-backdrop"
          aria-label="关闭侧边栏"
          onClick={() => props.setRightOpen(false)}
        />
      )}
      <aside
        className="qq-live-sidebar flex gap-4 min-w-0 flex-col overflow-hidden border-r border-(--theme-border-default) bg-(--theme-surface-panel) px-2 py-3"
        aria-label={title}
      >
        {['messages', 'contacts', 'spaces', 'favorites'].includes(
          props.activeNav
        ) && (
          <div className="flex items-center gap-1.5 rounded-lg border border-(--theme-border-subtle) bg-(--theme-surface-raised) px-2 text-(--theme-text-muted) focus-within:border-(--theme-accent-soft-border) focus-within:bg-(--theme-surface-input)">
            <Search className="size-4 shrink-0" />
            <TextInput
              className="qq9-text-input min-w-0 flex-1 py-2 text-xs text-(--theme-text-primary)"
              value={props.search}
              onChange={event => props.setSearch(event.target.value)}
              placeholder={
                props.activeNav === 'messages' ? '搜索会话' : '搜索本机记录'
              }
            />
          </div>
        )}
        {props.activeNav === 'messages' ? (
          <>
            <div className="min-h-0 overflow-auto">
              {filteredConversations.map(item => (
                <button
                  key={item.id}
                  className={`flex min-h-13 w-full items-center gap-2 rounded-lg border-0 bg-transparent px-2 text-left transition-colors hover:bg-(--theme-surface-hover) ${density} ${props.selected === item.id ? 'bg-(--theme-accent-soft)' : ''}`}
                  onClick={() => chooseConversation(item.id)}
                >
                  <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-(--theme-border-default) bg-(--theme-surface-active) text-[13px] font-bold text-(--theme-text-secondary) [&_img]:size-full [&_img]:object-cover">
                    {item.avatar ? (
                      <img src={item.avatar} alt="" />
                    ) : (
                      item.label.slice(0, 1)
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <b
                        className="min-w-0 flex-1 truncate text-[13px] font-semibold"
                        title={item.label}
                      >
                        {item.label}
                      </b>
                      <time className="ml-auto shrink-0 text-[10px] text-(--theme-text-muted)">
                        {formatTime(item.updatedAt)}
                      </time>
                      {props.unreadConversationIDs[item.id] ? (
                        <span
                          className="size-2 shrink-0 rounded-full bg-rose-500"
                          aria-label="有未读消息"
                          title="有未读消息"
                        />
                      ) : null}
                    </span>
                    <small
                      className="mt-0.5 block truncate text-[11px] text-(--theme-text-muted)"
                      title={
                        eventText(item.lastEvent || item.event) ||
                        scopeName(qqTarget(item.event).scope)
                      }
                    >
                      {eventText(item.lastEvent || item.event) ||
                        scopeName(qqTarget(item.event).scope)}
                    </small>
                  </span>
                </button>
              ))}
              {!filteredConversations.length ? (
                <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
                  打开通知、联系人或群 / 频道后，会话会显示在这里。
                </p>
              ) : null}
            </div>
          </>
        ) : props.activeNav === 'notifications' ? (
          <QQ9Notifications
            notifications={props.systemNotifications}
            clearNotifications={props.clearSystemNotifications}
            reconnect={props.reconnect}
          />
        ) : props.activeNav === 'contacts' ? (
          <QQ9Contacts
            contacts={props.contacts}
            search={props.search}
            openConversation={props.openContactConversation}
          />
        ) : props.activeNav === 'spaces' ? (
          <QQ9Spaces
            conversations={props.conversations}
            spaces={props.spaces}
            search={props.search}
            selectConversation={chooseConversation}
            openConversation={props.openSpaceConversation}
          />
        ) : props.activeNav === 'favorites' ? (
          <QQ9Favorites
            favorites={visibleFavorites}
            selectConversation={chooseConversation}
          />
        ) : props.activeNav === 'profile' ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {profilePanel}
          </div>
        ) : props.activeNav === 'tools' ? (
          <QQ9Tools
            groups={props.groups}
            showUnavailable={props.showUnavailable}
            setShowUnavailable={props.setShowUnavailable}
            activeDefinition={props.activeDefinition}
            activeAction={props.activeAction}
            chooseAction={props.chooseAction}
            currentScopeForActions={props.currentScopeForActions}
            formValues={props.formValues}
            setFormValues={props.setFormValues}
            busy={props.busy}
            executeTool={props.executeTool}
          />
        ) : props.activeNav === 'audit' ? (
          <QQ9Audit tools={props.tools} clear={props.clearAudit} />
        ) : (
          <QQ9Settings
            preferences={props.preferences}
            setPreferences={props.setPreferences}
            clearHistory={props.clearHistory}
            resetLayout={props.resetLayout}
            recordMessages={props.recordMessages}
            recordBytes={props.recordBytes}
            onClearServerHistory={props.onClearServerHistory}
            serverClearing={props.serverClearing}
          />
        )}
      </aside>
      <main className="grid h-full min-h-0 min-w-0 overflow-hidden bg-(--theme-surface-panel) [grid-template-rows:auto_minmax(0,1fr)_auto]">
        <div className="border-b border-(--theme-border-default)">
          <header className="relative flex min-h-14.5 min-w-0 items-center justify-between px-5">
            <button
              className="flex min-w-0 items-center gap-2.5 rounded-md border-0 bg-transparent p-0 text-left text-inherit hover:bg-(--theme-surface-hover)"
              disabled={!props.currentEvent}
              aria-label="查看群资料"
              aria-expanded={conversationInfoOpen}
              title="查看群资料"
              onClick={() => setConversationInfoOpen(open => !open)}
            >
              <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--theme-border-default) bg-(--theme-surface-active) text-xs font-bold text-(--theme-text-secondary) [&_img]:size-full [&_img]:object-cover">
                {conversationAvatar ? (
                  <img src={conversationAvatar} alt="" />
                ) : (
                  (props.currentConversation?.label || 'Q').slice(0, 1)
                )}
              </span>
              <div className="min-w-0">
                <strong className="block truncate text-sm">
                  {props.currentConversation?.label || '在线聊天'}
                </strong>
                <small className="mt-0.5 block text-[11px] text-(--theme-text-muted)">
                  {props.currentEvent
                    ? scopeName(props.currentScope)
                    : '选择会话后可发送消息'}
                </small>
              </div>
            </button>
            {conversationInfoOpen && props.currentEvent ? (
              <section
                className="absolute top-[calc(100%+6px)] left-4 z-30 w-72 rounded-xl border border-(--theme-border-strong) bg-(--theme-surface-panel) p-3 shadow-(--theme-shadow-pop)"
                aria-label="群资料"
              >
                <div className="flex items-center gap-2">
                  <strong className="min-w-0 flex-1 truncate text-xs">
                    {props.currentConversation?.label || '当前会话'}
                  </strong>
                  <button
                    className="inline-flex size-6 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover)"
                    onClick={() => setConversationInfoOpen(false)}
                    aria-label="关闭群资料"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <div className="mt-2 border-t border-(--theme-border-subtle) pt-2 text-[11px] text-(--theme-text-muted)">
                  {props.profile.status === 'ready' ? (
                    <ProfileRows data={props.profile.data} />
                  ) : props.profile.status === 'loading' ? (
                    '正在读取群资料…'
                  ) : (
                    <div>
                      {props.profile.message || '群资料尚未读取。'}
                      <RefreshButton
                        label="读取群资料"
                        className="ml-1 align-middle"
                        onClick={props.refreshProfile}
                      />
                    </div>
                  )}
                </div>
              </section>
            ) : null}
            <div className="flex gap-1">
              {hasConversationProfile && !wideProfile && (
                <button
                  className="inline-flex size-7.5 items-center justify-center rounded-md border-0 bg-transparent text-(--theme-text-muted) hover:bg-(--theme-surface-hover) hover:text-(--theme-text-secondary) disabled:cursor-not-allowed disabled:opacity-40"
                  title="打开会话资料"
                  aria-label="打开会话资料抽屉"
                  disabled={!props.currentEvent}
                  onClick={() => {
                    if (isCompactLiveChat()) {
                      props.setActiveNav('profile')
                      props.setRightOpen(true)
                    } else {
                      setProfileOpen(true)
                    }
                  }}
                >
                  <Menu className="size-4" />
                </button>
              )}
            </div>
          </header>
        </div>
        <section
          ref={messageViewport}
          role="log"
          aria-label="会话消息"
          aria-live={readingHistory ? 'off' : 'polite'}
          aria-relevant="additions"
          tabIndex={0}
          className={`min-h-0 overflow-auto overscroll-contain bg-(--theme-surface-page) px-[clamp(22px,5%,64px)] py-6.5 ${font}`}
          onScroll={event => {
            const viewport = event.currentTarget
            const distanceToBottom =
              viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
            followNewest.current = distanceToBottom <= 96
            setReadingHistory(!followNewest.current)
          }}
        >
          {props.currentConversation ? (
            <div className="flex min-h-full flex-col justify-end">
              {props.messages.map((event, index) => (
                <QQ9Message
                  key={`${event.MessageId ?? index}:${event.CreateAt ?? index}`}
                  event={event}
                  mine={isBotMessage(event)}
                  botIdentity={props.botIdentity}
                  isQQ={props.isQQ}
                  favorite={favoriteFor(event)}
                  onFavorite={() => props.toggleFavorite(event)}
                  onDelete={() => props.deleteMessage(event)}
                  decoration={
                    props.decorations[
                      event.MessageId || event.serverMessageID || ''
                    ]
                  }
                  onDecorate={(action, emoji) =>
                    props.decorateMessage(event, action, emoji)
                  }
                  onOpenDirect={contact =>
                    props.openContactConversation(contact)
                  }
                  onMention={contact =>
                    props.setText(
                      `${props.text}${props.text && !props.text.endsWith(' ') ? ' ' : ''}@${contact.label} `
                    )
                  }
                  onReadProfile={() => props.refreshUserProfile(event)}
                />
              ))}
            </div>
          ) : (
            <div className="grid min-h-full place-content-center justify-items-center text-center text-(--theme-text-muted)">
              <Bot className="size-8" />
              <p className="my-2.5 text-sm text-(--theme-text-secondary)">
                选择一个 QQ 会话开始聊天
              </p>
              <small className="text-[11px]">
                从左侧选择联系人或群聊，开始一段对话。
              </small>
            </div>
          )}
          {props.currentConversation && !props.messages.length ? (
            <p className="grid min-h-full place-content-center justify-items-center text-center text-[11px] text-(--theme-text-muted)">
              此会话暂无本机历史消息。
            </p>
          ) : null}
          {readingHistory && props.currentConversation && (
            <button
              type="button"
              className="sticky bottom-0 mx-auto -mt-8 block rounded-full border border-(--theme-border-default) bg-(--theme-surface-panel) px-3 py-1 text-xs shadow-sm"
              onClick={() => {
                const viewport = messageViewport.current
                if (!viewport) return
                viewport.scrollTop = viewport.scrollHeight
                viewport.focus({ preventScroll: true })
                followNewest.current = true
                setReadingHistory(false)
              }}
            >
              回到最新消息
            </button>
          )}
        </section>
        <QQ9Composer
          currentConversation={props.currentConversation}
          currentScope={props.currentScope}
          isQQ={props.isQQ}
          state={props.state}
          text={props.text}
          setText={props.setText}
          contacts={props.contacts}
          attachment={props.attachment}
          setAttachment={props.setAttachment}
          attachmentInput={props.attachmentInput}
          send={props.send}
          openHistory={() => {
            props.setActiveNav('audit')
            props.setRightOpen(true)
          }}
        />
      </main>
      {showProfileDrawer && (
        <>
          {profileOpen && !wideProfile && (
            <button
              className="qq-live-profile-backdrop absolute inset-0 z-50 border-0"
              onClick={() => setProfileOpen(false)}
              aria-label="关闭会话资料"
            />
          )}
          <aside
            className={`qq-live-profile-drawer ${wideProfile ? 'qq-live-profile-drawer-docked relative z-10' : 'absolute top-0 right-0 bottom-0 z-[60]'} flex min-h-0 w-80 flex-col overflow-hidden border-l border-(--theme-border-default) bg-(--theme-surface-panel)`}
            aria-label="会话资料"
          >
            {!wideProfile && (
              <button
                className="absolute top-2 right-2 z-10 inline-flex size-8 items-center justify-center rounded-md border-0 bg-(--theme-surface-panel) text-(--theme-text-muted) hover:bg-(--theme-surface-hover)"
                onClick={() => setProfileOpen(false)}
                aria-label="关闭会话资料"
              >
                <X className="size-4" />
              </button>
            )}
            <div
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${wideProfile ? 'pt-3' : 'pt-8'}`}
            >
              {profilePanel}
            </div>
          </aside>
        </>
      )}
    </div>
  )
}
