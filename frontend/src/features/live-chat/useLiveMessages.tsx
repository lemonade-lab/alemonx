import { useCallback, useEffect, useMemo } from 'react'
import * as flattedJSON from 'flatted'
import {
  qqActionCatalog,
  type QQActionDefinition,
  type QQScope
} from '../../components/qqActionCatalog'
import { type QQContact, type QQSpace } from '../../components/qqChatStorage'
import { createRandomID } from '../../lib/randomId'
import {
  type LiveEvent,
  type Conversation,
  qqTarget,
  conversationTarget,
  conversationID,
  isBotMessage,
  contactFromEvent,
  scopeName
} from '../../components/chatMessageUtils'
import {
  type Upload,
  type PendingAction,
  requestTimeout,
  deviceID,
  uploadActions,
  hasRawSendContext,
  safeGroupAvatarSource,
  spaceIdentity,
  isPlaceholderSpace,
  mergeSpaces,
  messageFormat,
  fileData,
  initialValues,
  valuesToInput
} from '../../components/liveChatPayloads'
import { useLiveSession } from './useLiveSession'

export function useLiveMessages(
  {
    events,
    openedConversationIDs,
    contacts,
    spaces,
    setSpaces,
    openedConversations,
    selected,
    setSelected,
    activeAction,
    setContacts,
    socket,
    setError,
    pendingRef,
    setPending,
    pendingTimers,
    resolvePending,
    cleanupUpload,
    groupInfoTimer,
    groupInfoQueue,
    queuedGroupInfo,
    prefetchedGroupInfo,
    groupInfoAttempts,
    groupInfoRetryTimers,
    queueGroupInfoReadRef,
    state,
    setBotProfile,
    text,
    attachment,
    setEvents,
    setText,
    setDrafts,
    setAttachment,
    setConfirmation,
    setDecorations,
    typing,
    setTyping,
    typingTimer,
    formValues,
    setActiveAction,
    setFormValues,
    pending
  }: Pick<
    ReturnType<typeof useLiveSession>,
    | 'events'
    | 'openedConversationIDs'
    | 'contacts'
    | 'spaces'
    | 'setSpaces'
    | 'openedConversations'
    | 'selected'
    | 'setSelected'
    | 'activeAction'
    | 'setContacts'
    | 'socket'
    | 'setError'
    | 'pendingRef'
    | 'setPending'
    | 'pendingTimers'
    | 'resolvePending'
    | 'cleanupUpload'
    | 'groupInfoTimer'
    | 'groupInfoQueue'
    | 'queuedGroupInfo'
    | 'prefetchedGroupInfo'
    | 'groupInfoAttempts'
    | 'groupInfoRetryTimers'
    | 'queueGroupInfoReadRef'
    | 'state'
    | 'setBotProfile'
    | 'text'
    | 'attachment'
    | 'setEvents'
    | 'setText'
    | 'setDrafts'
    | 'setAttachment'
    | 'setConfirmation'
    | 'setDecorations'
    | 'typing'
    | 'setTyping'
    | 'typingTimer'
    | 'formValues'
    | 'setActiveAction'
    | 'setFormValues'
    | 'pending'
  >,
  { root }: Pick<{ root: string }, 'root'>
) {
  const conversations = useMemo(() => {
    const all = new Map<string, Conversation>()
    for (const event of events) {
      const target = conversationTarget(event)
      if (target.endsWith(':')) continue
      const id = conversationID(event)
      const privateChat =
        target.startsWith('c2c:') || target.startsWith('direct:')
      // New people are collected as contacts, but a private thread is only
      // created after the user explicitly opens that person from their avatar
      // or the contacts list.
      if (privateChat && !openedConversationIDs.includes(id)) continue
      const previous = all.get(id)
      const scope = qqTarget(event).scope
      // Delivery records are authored by the robot, but their target still
      // identifies the person / group / channel. Resolve that identity from
      // the local directory so an outgoing message cannot turn a chat into
      // a conversation named “机器人”.
      const knownContact = privateChat
        ? contacts.find(
            item =>
              item.id ===
              `user:${event.UserId || event.OpenId?.replace(/^C2C:/, '') || ''}`
          )
        : undefined
      const knownSpace = !privateChat
        ? spaces.find(
            item =>
              item.id ===
              `channel:${qqTarget(event).scope}:${qqTarget(event).targetId}`
          )
        : undefined
      const identityEvent = knownContact
        ? {
            ...event,
            UserName: knownContact.label,
            UserAvatar: knownContact.avatar
          }
        : knownSpace
          ? {
              ...event,
              ChannelName: knownSpace.label,
              ChannelAvatar: knownSpace.avatar
            }
          : event
      const metadata = previous?.event || identityEvent
      const latest =
        !previous ||
        (event.CreateAt || 0) >=
          (previous.lastEvent?.CreateAt || previous.updatedAt)
          ? event
          : previous.lastEvent
      all.set(id, {
        id,
        private: previous?.private ?? privateChat,
        // A sent robot message must never replace the conversation identity.
        event: isBotMessage(event) ? metadata : identityEvent,
        label:
          knownContact?.label ||
          knownSpace?.label ||
          previous?.label ||
          (isBotMessage(event)
            ? `${scopeName(qqTarget(event).scope)} ${qqTarget(event).targetId}`
            : privateChat
              ? event.UserName || event.UserId || '私聊'
              : event.ChannelName ||
                event.ChannelId ||
                event.GuildId ||
                '群 / 频道'),
        avatar:
          knownContact?.avatar ||
          knownSpace?.avatar ||
          previous?.avatar ||
          (privateChat
            ? event.UserAvatar
            : scope !== 'group'
              ? event.ChannelAvatar
              : undefined),
        lastEvent: latest,
        updatedAt:
          latest?.CreateAt || previous?.updatedAt || event.CreateAt || 0
      })
    }
    return [...all.values()].sort(
      (left, right) => right.updatedAt - left.updatedAt
    )
  }, [contacts, events, openedConversationIDs, spaces])

  useEffect(() => {
    const learned = events.flatMap(event => {
      const target = qqTarget(event)
      if (
        !target.targetId ||
        !['group', 'channel', 'direct'].includes(target.scope)
      )
        return []
      return [
        {
          id: `channel:${target.scope}:${target.targetId}`,
          label:
            event.ChannelName ||
            (target.scope === 'group'
              ? target.targetId
              : event.GuildId || event.ChannelId) ||
            target.targetId,
          avatar: target.scope === 'group' ? undefined : event.ChannelAvatar,
          scope: target.scope as QQSpace['scope'],
          source: 'conversation' as const,
          updatedAt: event.CreateAt || Date.now()
        }
      ]
    })
    if (learned.length) setSpaces(current => mergeSpaces(current, learned))
  }, [events, setSpaces])

  const allConversations = useMemo(() => {
    const merged = new Map(openedConversations.map(item => [item.id, item]))
    for (const conversation of conversations) {
      const opened = merged.get(conversation.id)
      // A first outgoing message may be the newest event. Keep the locally
      // chosen contact/space identity instead of renaming the chat to bot.
      if (opened && isBotMessage(conversation.event)) {
        const unresolved = /^(群|频道|私聊|频道私信) /.test(conversation.label)
        const openedAvatar =
          qqTarget(conversation.event).scope === 'group'
            ? safeGroupAvatarSource(opened.avatar) || undefined
            : opened.avatar
        merged.set(conversation.id, {
          ...conversation,
          event: opened.event,
          label: unresolved ? opened.label : conversation.label,
          avatar: conversation.avatar || openedAvatar,
          private: conversation.private
        })
      } else {
        merged.set(conversation.id, conversation)
      }
    }
    return [...merged.values()].sort(
      (left, right) => right.updatedAt - left.updatedAt
    )
  }, [conversations, openedConversations])

  // A social inbox should open on the most recent thread.  The message column
  // itself is bottom-anchored, so this does not rely on an imperative scroll.
  useEffect(() => {
    if (!selected && allConversations.length)
      setSelected(allConversations[0].id)
  }, [allConversations, selected, setSelected])

  const currentConversation = allConversations.find(
    item => item.id === selected
  )
  const currentEvent = currentConversation?.event
  const isQQ = currentEvent?.Platform === 'qq-bot'
  const currentScope: QQScope | '' =
    currentEvent && isQQ ? qqTarget(currentEvent).scope : ''
  const messages = useMemo(
    () =>
      currentConversation
        ? events.filter(event => conversationID(event) === selected)
        : [],
    [currentConversation, events, selected]
  )
  const activeDefinition = qqActionCatalog.find(
    item => item.id === activeAction
  )

  useEffect(() => {
    const learned = new Map<string, QQContact>()
    for (const event of events) {
      const contact = contactFromEvent(event)
      if (contact) learned.set(contact.id, contact)
    }
    if (!learned.size) return
    setContacts(current => {
      const merged = new Map(current.map(item => [item.id, item]))
      learned.forEach((item, id) => {
        const old = merged.get(id)
        if (!old || old.lastInteractionAt < item.lastInteractionAt)
          merged.set(id, item)
      })
      return [...merged.values()]
        .sort((a, b) => b.lastInteractionAt - a.lastInteractionAt)
        .slice(0, 200)
    })
  }, [events, setContacts])

  const callAction = useCallback(
    (
      action: string,
      input: Record<string, unknown>,
      pendingAction: PendingAction
    ) => {
      if (socket.current?.readyState !== WebSocket.OPEN) {
        setError('在线连接已断开，无法执行操作。')
        return ''
      }
      const createdAt = Date.now()
      const requestID = `${deviceID}:${createdAt}:${createRandomID().slice(0, 8)}`
      const next = { ...pendingRef.current, [requestID]: pendingAction }
      pendingRef.current = next
      setPending(next)
      try {
        socket.current.send(
          flattedJSON.stringify({
            protocol: 'cbp',
            version: 1,
            type: 'action.req',
            id: requestID,
            timestamp: createdAt,
            source: { role: 'app-client', deviceId: deviceID },
            payload: { action, input }
          })
        )
        pendingTimers.current[requestID] = window.setTimeout(
          () =>
            resolvePending(requestID, {
              state: 'timeout',
              summary: 'QQ Bot 在 20 秒内未返回结果，无法确认是否执行成功。'
            }),
          requestTimeout
        )
        return requestID
      } catch {
        delete next[requestID]
        pendingRef.current = next
        setPending(next)
        pendingAction.uploads?.forEach(upload => void cleanupUpload(upload))
        setError('操作未发出，在线连接已断开。')
        return ''
      }
    },
    [
      cleanupUpload,
      pendingRef,
      pendingTimers,
      resolvePending,
      setError,
      setPending,
      socket
    ]
  )

  const runGroupInfoQueue = useCallback(() => {
    if (groupInfoTimer.current) return
    const runNext = () => {
      groupInfoTimer.current = null
      const event = groupInfoQueue.current.shift()
      if (!event) return
      const target = qqTarget(event)
      delete queuedGroupInfo.current[target.targetId]
      if (
        !target.targetId ||
        target.scope !== 'group' ||
        prefetchedGroupInfo.current[target.targetId] ||
        (groupInfoAttempts.current[target.targetId] || 0) >= 3
      ) {
        if (groupInfoQueue.current.length)
          groupInfoTimer.current = window.setTimeout(runNext, 2000)
        return
      }
      if (socket.current?.readyState !== WebSocket.OPEN) {
        groupInfoQueue.current.unshift(event)
        queuedGroupInfo.current[target.targetId] = true
        return
      }
      const definition = qqActionCatalog.find(item => item.id === 'group.info')
      if (!definition) return
      groupInfoAttempts.current[target.targetId] =
        (groupInfoAttempts.current[target.targetId] || 0) + 1
      callAction(
        'group.info',
        valuesToInput(definition, initialValues(definition, event), event),
        {
          kind: 'profile',
          action: 'group.info',
          target: `群 ${target.targetId}`,
          quiet: true,
          onResult: (results, nextState) => {
            const retry = () => {
              if (
                groupInfoAttempts.current[target.targetId] >= 3 ||
                groupInfoRetryTimers.current[target.targetId]
              )
                return
              groupInfoRetryTimers.current[target.targetId] = window.setTimeout(
                () => {
                  delete groupInfoRetryTimers.current[target.targetId]
                  queueGroupInfoReadRef.current(event.context ?? event)
                },
                10_000
              )
            }
            if (nextState !== 'success') {
              retry()
              return
            }
            const hydrated = spaceIdentity(results, {
              id: `channel:group:${target.targetId}`,
              label: event.ChannelName || `群 ${target.targetId}`,
              scope: 'group',
              source: 'conversation',
              updatedAt: Date.now()
            })
            setSpaces(current => mergeSpaces(current, [hydrated]))
            if (!isPlaceholderSpace(hydrated) && hydrated.avatar) {
              prefetchedGroupInfo.current[target.targetId] = true
              delete groupInfoAttempts.current[target.targetId]
              return
            }
            retry()
          }
        }
      )
      if (groupInfoQueue.current.length)
        groupInfoTimer.current = window.setTimeout(runNext, 2000)
    }
    runNext()
  }, [
    callAction,
    groupInfoAttempts,
    groupInfoQueue,
    groupInfoRetryTimers,
    groupInfoTimer,
    prefetchedGroupInfo,
    queueGroupInfoReadRef,
    queuedGroupInfo,
    setSpaces,
    socket
  ])

  const queueGroupInfoRead = useCallback(
    (event: LiveEvent) => {
      if (event.Platform !== 'qq-bot') return
      const target = qqTarget(event)
      if (
        target.scope !== 'group' ||
        !target.targetId ||
        prefetchedGroupInfo.current[target.targetId] ||
        (groupInfoAttempts.current[target.targetId] || 0) >= 3 ||
        queuedGroupInfo.current[target.targetId]
      )
        return
      queuedGroupInfo.current[target.targetId] = true
      groupInfoQueue.current.push(event.context ?? event)
      runGroupInfoQueue()
    },
    [
      groupInfoAttempts,
      groupInfoQueue,
      prefetchedGroupInfo,
      queuedGroupInfo,
      runGroupInfoQueue
    ]
  )

  useEffect(() => {
    queueGroupInfoReadRef.current = queueGroupInfoRead
  }, [queueGroupInfoRead, queueGroupInfoReadRef])

  useEffect(() => {
    if (state !== 'connected') return
    for (const event of events) queueGroupInfoRead(event)
  }, [events, queueGroupInfoRead, state])

  const requestAutoRead = useCallback(() => {
    if (socket.current?.readyState !== WebSocket.OPEN) return
    const request = (action: 'me.info' | 'me.guilds' | 'guild.list') => {
      const definition = qqActionCatalog.find(item => item.id === action)
      if (!definition) return
      callAction(action, valuesToInput(definition, initialValues(definition)), {
        kind: 'profile',
        action,
        target: action === 'me.info' ? '当前机器人' : '全局目录',
        onResult: (results, nextState, summary) => {
          if (action !== 'me.info') return
          setBotProfile(
            nextState === 'success'
              ? {
                  status: 'ready',
                  data: results[0]?.data,
                  updatedAt: Date.now()
                }
              : {
                  status: nextState === 'timeout' ? 'failed' : 'unavailable',
                  message: summary,
                  updatedAt: Date.now()
                }
          )
        }
      })
    }
    request('me.info')
    request('me.guilds')
    request('guild.list')
  }, [callAction, setBotProfile, socket])

  useEffect(() => {
    if (state === 'connected') requestAutoRead()
  }, [requestAutoRead, state])

  const uploadFile = async (file: File) => {
    if (file.size === 0) throw new Error('所选文件为空，请重新选择后发送。')
    const body = new FormData()
    body.append('root', root)
    body.append('deviceId', deviceID)
    body.append('file', file)
    const response = await fetch('/api/v1/robot/live/upload', {
      method: 'POST',
      body
    })
    const data = (await response.json()) as Upload & { error?: string }
    if (!response.ok || !data.uploadId || !data.path)
      throw new Error(data.error || '文件暂存失败。')
    return data
  }

  const send = async () => {
    if (
      !currentConversation ||
      !isQQ ||
      socket.current?.readyState !== WebSocket.OPEN
    )
      return
    const value = text.trim()
    if (!value && !attachment) return
    let upload: Upload | undefined
    const sendMessage = async () => {
      if (attachment) upload = await uploadFile(attachment)
      const sourceEvent = currentEvent?.context ?? currentEvent
      if (!sourceEvent) return
      const target = qqTarget(sourceEvent)
      const fileName = attachment?.name || ''
      const action =
        upload && (target.scope === 'group' || target.scope === 'c2c')
          ? 'media.send'
          : hasRawSendContext(currentEvent)
            ? 'message.send'
            : target.scope === 'c2c' || target.scope === 'direct'
              ? 'message.send.user'
              : target.scope === 'channel'
                ? 'message.send.channel'
                : 'message.send.target'
      const format = [
        ...(value
          ? messageFormat(value, target.scope === 'group' ? contacts : [])
          : []),
        ...(upload
          ? [
              {
                type: attachment?.type.startsWith('image/')
                  ? 'ImageFile'
                  : 'File',
                value: upload.path,
                name: fileName
              }
            ]
          : [])
      ]
      const input =
        action === 'media.send'
          ? {
              event: sourceEvent,
              target,
              params: {
                type: attachment?.type.startsWith('image/') ? 'image' : 'file',
                filePath: upload?.path,
                content: value
              }
            }
          : action === 'message.send.user'
            ? { UserId: target.targetId, params: { format } }
            : action === 'message.send.channel'
              ? { ChannelId: target.targetId, params: { format } }
              : action === 'message.send.target'
                ? { target, params: { format } }
                : { event: sourceEvent, target, params: { format } }
      const requestID = callAction(action, input, {
        kind: 'send',
        action,
        messageID: '',
        uploads: upload ? [upload] : [],
        target: `${scopeName(target.scope)} ${target.targetId}`
      })
      if (!requestID) return
      setEvents(current => [
        ...current.slice(-499),
        {
          name: currentConversation.private
            ? 'private.message.create'
            : 'message.create',
          MessageId: requestID,
          CreateAt: Date.now(),
          MessageText: value || `📎 ${fileName}`,
          UserName: '机器人',
          senderType: 'bot',
          Platform: 'qq-bot',
          ...(currentConversation.private
            ? { UserId: currentEvent?.UserId, OpenId: currentEvent?.OpenId }
            : {
                ChannelId: currentEvent?.ChannelId,
                GuildId: currentEvent?.GuildId,
                SpaceId: currentEvent?.SpaceId
              }),
          context: sourceEvent,
          delivery: 'sending'
        }
      ])
      pendingRef.current[requestID].messageID = requestID
      setText('')
      setDrafts(current => {
        const next = { ...current }
        delete next[selected]
        return next
      })
      setAttachment(null)
      setError('')
    }
    try {
      await sendMessage()
    } catch (reason) {
      if (upload) void cleanupUpload(upload)
      setError(reason instanceof Error ? reason.message : '文件发送准备失败。')
    }
  }

  const deleteMessage = (event: LiveEvent) => {
    if (!isQQ || !event.serverMessageID || !event.context) return
    const target = qqTarget(event.context)
    setConfirmation({
      title: '确认撤回消息',
      message: `将撤回 QQ 消息 ${event.serverMessageID}。撤回后对方将无法继续看到该消息。`,
      confirmLabel: '撤回消息',
      destructive: true,
      onConfirm: () =>
        callAction(
          'message.delete',
          { event: event.context, target, MessageId: event.serverMessageID },
          {
            kind: 'delete',
            action: 'message.delete',
            messageID: event.MessageId,
            target: `${scopeName(target.scope)} ${target.targetId}`
          }
        )
    })
  }

  const decorateMessage = (
    event: LiveEvent,
    action:
      'message.pin' | 'message.unpin' | 'reaction.add' | 'reaction.remove',
    emoji = '👍'
  ) => {
    if (
      !isQQ ||
      !event.serverMessageID ||
      !event.context ||
      qqTarget(event.context).scope !== 'channel'
    )
      return
    const target = qqTarget(event.context)
    const input = action.startsWith('reaction.')
      ? {
          event: event.context,
          target,
          MessageId: event.serverMessageID,
          EmojiId: emoji
        }
      : { event: event.context, target, MessageId: event.serverMessageID }
    callAction(action, input, {
      kind: 'tool',
      action,
      target: `${scopeName(target.scope)} ${target.targetId}`,
      onResult: (_results, state) => {
        if (state !== 'success') return
        setDecorations(current => {
          const messageID = event.MessageId || event.serverMessageID || ''
          const previous = current[messageID] || {}
          const reactions = new Set(previous.reactions || [])
          if (action === 'reaction.add') reactions.add(emoji)
          if (action === 'reaction.remove') reactions.delete(emoji)
          return {
            ...current,
            [messageID]: {
              pinned:
                action === 'message.pin'
                  ? true
                  : action === 'message.unpin'
                    ? false
                    : previous.pinned,
              reactions: [...reactions]
            }
          }
        })
      }
    })
  }

  const notifyTyping = (value: string) => {
    if (
      !value ||
      !currentEvent ||
      !isQQ ||
      qqTarget(currentEvent).scope !== 'c2c' ||
      typing ||
      socket.current?.readyState !== WebSocket.OPEN
    )
      return
    setTyping(true)
    const target = qqTarget(currentEvent)
    callAction(
      'message.input.notify',
      {
        event: currentEvent.context ?? currentEvent,
        target,
        params: { input_type: 1, input_second: 5 }
      },
      {
        kind: 'typing',
        action: 'message.input.notify',
        target: `${scopeName(target.scope)} ${target.targetId}`,
        onResult: (_results, state, summary) => {
          if (state !== 'success') setError(`输入状态未能同步：${summary}`)
        }
      }
    )
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => setTyping(false), 4_000)
  }

  const executeToolConfirmed = async () => {
    if (!activeDefinition) return
    const uploads: Upload[] = []
    const values = { ...formValues }
    const runTool = async () => {
      for (const field of activeDefinition.fields.filter(
        field => field.kind === 'file'
      )) {
        const localFile = values[field.key]
        if (!(localFile instanceof File)) continue
        const upload = await uploadFile(localFile)
        uploads.push(upload)
        if (activeDefinition.id.startsWith('file.send.')) {
          values.file_path = upload.path
          values.file_data = await fileData(localFile)
        } else if (activeDefinition.id === 'media.send.user')
          values.data = await fileData(localFile)
        else if (activeDefinition.id === 'media.upload.chunked')
          values.file_path = upload.path
        else values.filePath = upload.path
      }
      if (
        uploadActions.has(activeDefinition.id) &&
        !uploads.length &&
        !values.url
      ) {
        setError('请提供本地文件或 URL。')
        return
      }
      const input = valuesToInput(activeDefinition, values, currentEvent)
      const target = currentEvent ? qqTarget(currentEvent) : undefined
      const requestID = callAction(activeDefinition.id, input, {
        kind: 'tool',
        action: activeDefinition.id,
        uploads,
        target: target
          ? `${scopeName(target.scope)} ${target.targetId}`
          : '全局',
        onResult: (results, nextState) => {
          if (
            nextState !== 'success' ||
            !target ||
            !['group.info', 'channel.info', 'guild.info'].includes(
              activeDefinition.id
            )
          )
            return
          const hydrated = spaceIdentity(results, {
            id: `channel:${target.scope}:${target.targetId}`,
            label:
              currentEvent?.ChannelName ||
              `${scopeName(target.scope)} ${target.targetId}`,
            avatar:
              target.scope === 'group'
                ? undefined
                : currentEvent?.ChannelAvatar,
            scope: target.scope as QQSpace['scope'],
            source: 'conversation',
            updatedAt: Date.now()
          })
          setSpaces(current => mergeSpaces(current, [hydrated]))
          if (
            target.scope === 'group' &&
            !isPlaceholderSpace(hydrated) &&
            hydrated.avatar
          )
            prefetchedGroupInfo.current[target.targetId] = true
        }
      })
      if (!requestID) return
      setError('')
    }
    try {
      await runTool()
    } catch (reason) {
      uploads.forEach(upload => void cleanupUpload(upload))
      setError(reason instanceof Error ? reason.message : '操作准备失败。')
    }
  }

  const executeTool = async () => {
    if (!activeDefinition) return
    const hasContext =
      activeDefinition.scopes.includes('global') || (isQQ && currentEvent)
    if (!hasContext) {
      setError('请先选择 QQ 会话；该工具需要当前会话上下文。')
      return
    }
    for (const field of activeDefinition.fields)
      if (field.required && !formValues[field.key]) {
        setError(`请填写「${field.label}」。`)
        return
      }
    if (activeDefinition.risk !== 'high') {
      await executeToolConfirmed()
      return
    }
    const target = currentEvent
      ? `${scopeName(qqTarget(currentEvent).scope)} ${qqTarget(currentEvent).targetId}`
      : '机器人全局设置'
    setConfirmation({
      title: `确认执行「${activeDefinition.title}」`,
      message: `目标：${target}\n此操作会直接影响 QQ 平台，必须逐次确认。`,
      confirmLabel: '确认执行',
      destructive: true,
      onConfirm: () => void executeToolConfirmed()
    })
  }

  const chooseAction = (action: QQActionDefinition) => {
    setActiveAction(action.id)
    setFormValues(initialValues(action, currentEvent))
    setError('')
  }

  const groups = [...new Set(qqActionCatalog.map(item => item.group))]
  const busy = Object.values(pending).some(item => item.kind === 'tool')
  return {
    currentEvent,
    isQQ,
    callAction,
    messages,
    currentConversation,
    currentScope,
    allConversations,
    notifyTyping,
    send,
    deleteMessage,
    decorateMessage,
    groups,
    activeDefinition,
    chooseAction,
    busy,
    executeTool
  } as const
}
