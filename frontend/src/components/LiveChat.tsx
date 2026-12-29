import { useCallback, useEffect } from 'react'
import { qqActionCatalog } from './qqActionCatalog'
import {
  clearQQChatStore,
  favoriteExpiry,
  resetQQChatWindowLayout,
  type QQContact,
  type QQSpace
} from './qqChatStorage'
import { mergeDirectory } from './qqChatDirectory'
import { ConfirmDialog } from './ConfirmDialog'
import { createRandomID } from '../lib/randomId'
import { QQ9ChatShell } from './ChatShell'
import {
  isCompactLiveChat,
  type LiveEvent,
  eventText,
  makeSpaceConversation
} from './chatMessageUtils'
import {
  chatErrorMessage,
  makeDirectConversation,
  initialValues,
  valuesToInput
} from './liveChatPayloads'
import { useLiveSession } from '../features/live-chat/useLiveSession'
import { useLiveMessages } from '../features/live-chat/useLiveMessages'
import { useLiveManagement } from '../features/live-chat/useLiveManagement'

export function LiveChat({ root }: { root: string }) {
  const liveSession = useLiveSession({ root })
  const liveMessages = useLiveMessages(liveSession, { root })
  const liveManagement = useLiveManagement(liveMessages, liveSession)
  const {
    currentConversation,
    callAction,
    currentScope,
    allConversations,
    currentEvent,
    messages,
    isQQ,
    notifyTyping,
    send,
    deleteMessage,
    decorateMessage,
    groups,
    activeDefinition,
    chooseAction,
    busy,
    executeTool
  } = liveMessages
  const {
    setFavorites,
    preferences,
    setOpenedConversationIDs,
    setOpenedConversations,
    setSelected,
    setText,
    drafts,
    setActiveNav,
    setRightOpen,
    setTools,
    setEvents,
    setDrafts,
    setContacts,
    setSpaces,
    setSystemNotifications,
    setUnreadConversationIDs,
    clearRobotChatHistory,
    refetchChatSummary,
    setError,
    chatSummaryData,
    setPreferences,
    state,
    activeNav,
    rightOpen,
    search,
    setSearch,
    reconnect,
    systemNotifications,
    unreadConversationIDs,
    selected,
    text,
    attachment,
    setAttachment,
    attachmentInput,
    decorations,
    favorites,
    contacts,
    spaces,
    profile,
    members,
    botProfile,
    botIdentity,
    userProfile,
    roles,
    groupBotState,
    groupMuteSetting,
    joinRequests,
    showUnavailable,
    setShowUnavailable,
    activeAction,
    formValues,
    setFormValues,
    tools,
    clearingServerHistory,
    confirmation,
    setConfirmation
  } = liveSession
  const {
    refreshMembers,
    refreshProfile,
    refreshUserProfile,
    manageMember,
    manageChannel,
    refreshRoles,
    manageRole,
    manageJoinRequest
  } = liveManagement

  const toggleFavorite = (event: LiveEvent) => {
    if (!currentConversation) return
    const messageId =
      event.MessageId || `${event.CreateAt || Date.now()}:${eventText(event)}`
    setFavorites(current => {
      const existing = current.find(
        item =>
          item.conversationId === currentConversation.id &&
          item.messageId === messageId
      )
      if (existing) return current.filter(item => item !== existing)
      return [
        {
          id: createRandomID(),
          conversationId: currentConversation.id,
          messageId,
          text: eventText(event).slice(0, 160) || '非文本消息',
          createdAt: Date.now(),
          expiresAt: favoriteExpiry(preferences.favoriteRetention)
        },
        ...current
      ]
    })
  }
  const openContactConversation = (contact: QQContact) => {
    const conversation = makeDirectConversation(contact)
    setOpenedConversationIDs(current =>
      current.includes(conversation.id)
        ? current
        : [...current, conversation.id]
    )
    setOpenedConversations(current =>
      mergeDirectory(
        current,
        [conversation],
        item => item.id,
        item => item.updatedAt
      )
    )
    setSelected(conversation.id)
    setText(drafts[conversation.id] || '')
    setActiveNav('messages')
    if (isCompactLiveChat()) setRightOpen(false)
  }
  const openSpaceConversation = (space: QQSpace) => {
    const conversation = makeSpaceConversation(space)
    setOpenedConversations(current =>
      mergeDirectory(
        current,
        [conversation],
        item => item.id,
        item => item.updatedAt
      )
    )
    setSelected(conversation.id)
    setText(drafts[conversation.id] || '')
    setActiveNav('messages')
    if (isCompactLiveChat()) setRightOpen(false)
  }
  const clearAudit = () => setTools([])
  const wipeLocalHistory = () => {
    clearQQChatStore(root)
    setEvents([])
    setDrafts({})
    setFavorites([])
    setContacts([])
    setSpaces([])
    setOpenedConversationIDs([])
    setOpenedConversations([])
    setSystemNotifications([])
    setUnreadConversationIDs({})
    setSelected('')
  }
  const clearHistory = () => {
    if (
      !window.confirm(
        '确认清除当前机器人在本机保存的聊天记录、草稿、联系人、群频道目录和收藏吗？不会影响 QQ 平台消息。'
      )
    )
      return
    wipeLocalHistory()
  }
  const clearServerHistory = () => {
    if (
      !window.confirm(
        '确认清除该机器人在服务端保存的聊天记录吗？本机缓存也会一并清除。不会影响 QQ 平台消息。'
      )
    )
      return
    void (async () => {
      try {
        await clearRobotChatHistory(root).unwrap()
        wipeLocalHistory()
        await refetchChatSummary()
      } catch (reason) {
        setError(chatErrorMessage(reason, '服务端聊天记录清理未完成。'))
      }
    })()
  }
  const chatRecordSummary = chatSummaryData?.items.find(
    item => item.root === root
  )
  const resetLayout = () => {
    resetQQChatWindowLayout(root)
    setRightOpen(true)
    setActiveNav('messages')
    setPreferences(current => ({
      ...current,
      density: 'comfortable',
      fontSize: 'medium',
      autoProfile: true,
      rightPanelOpen: true,
      activeNav: 'messages'
    }))
  }
  const runDirectoryRead = useCallback(
    (actionID: 'me.guilds' | 'guild.list') => {
      const definition = qqActionCatalog.find(item => item.id === actionID)
      if (!definition) return
      const requestID = callAction(
        actionID,
        valuesToInput(definition, initialValues(definition), undefined),
        { kind: 'tool', action: actionID, target: '全局目录' }
      )
      if (requestID) setError('')
    },
    [callAction, setError]
  )

  useEffect(() => {
    if (state !== 'connected') return
    if (activeNav === 'spaces') {
      runDirectoryRead('me.guilds')
      runDirectoryRead('guild.list')
      return
    }
    if (
      activeNav === 'contacts' &&
      (currentScope === 'channel' || currentScope === 'direct')
    )
      refreshMembers()
  }, [activeNav, currentScope, refreshMembers, runDirectoryRead, state])

  return (
    <>
      <QQ9ChatShell
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        rightOpen={rightOpen}
        setRightOpen={setRightOpen}
        search={search}
        setSearch={setSearch}
        state={state}
        reconnect={reconnect}
        conversations={allConversations}
        systemNotifications={systemNotifications}
        clearSystemNotifications={() => setSystemNotifications([])}
        unreadConversationIDs={unreadConversationIDs}
        selected={selected}
        selectConversation={id => {
          setSelected(id)
          setText(drafts[id] || '')
          setActiveNav('messages')
        }}
        currentConversation={currentConversation}
        currentEvent={currentEvent}
        currentScope={currentScope}
        messages={messages}
        isQQ={isQQ}
        text={text}
        setText={value => {
          setText(value)
          setDrafts(current => ({ ...current, [selected]: value }))
          notifyTyping(value)
        }}
        attachment={attachment}
        setAttachment={setAttachment}
        attachmentInput={attachmentInput}
        send={send}
        deleteMessage={deleteMessage}
        decorateMessage={decorateMessage}
        decorations={decorations}
        toggleFavorite={toggleFavorite}
        favorites={favorites}
        contacts={contacts}
        spaces={spaces}
        preferences={preferences}
        setPreferences={setPreferences}
        profile={profile}
        refreshProfile={refreshProfile}
        members={members}
        refreshMembers={refreshMembers}
        botProfile={botProfile}
        botIdentity={botIdentity}
        userProfile={userProfile}
        refreshUserProfile={refreshUserProfile}
        manageMember={manageMember}
        manageChannel={manageChannel}
        roles={roles}
        refreshRoles={refreshRoles}
        manageRole={manageRole}
        groupBotState={groupBotState}
        groupMuteSetting={groupMuteSetting}
        joinRequests={joinRequests}
        manageJoinRequest={manageJoinRequest}
        groups={groups}
        showUnavailable={showUnavailable}
        setShowUnavailable={setShowUnavailable}
        activeDefinition={activeDefinition}
        activeAction={activeAction}
        chooseAction={chooseAction}
        currentScopeForActions={currentScope}
        formValues={formValues}
        setFormValues={setFormValues}
        busy={busy}
        executeTool={executeTool}
        tools={tools}
        clearAudit={clearAudit}
        clearHistory={clearHistory}
        resetLayout={resetLayout}
        recordMessages={chatRecordSummary?.messages ?? 0}
        recordBytes={chatRecordSummary?.bytes ?? 0}
        onClearServerHistory={clearServerHistory}
        serverClearing={clearingServerHistory}
        runDirectoryRead={runDirectoryRead}
        openContactConversation={openContactConversation}
        openSpaceConversation={openSpaceConversation}
      />
      <ConfirmDialog
        open={Boolean(confirmation)}
        title={confirmation?.title || ''}
        message={confirmation?.message || ''}
        confirmLabel={confirmation?.confirmLabel}
        destructive={confirmation?.destructive}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => {
          const current = confirmation
          setConfirmation(null)
          current?.onConfirm()
        }}
      />
    </>
  )
}
