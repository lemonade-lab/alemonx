import { useCallback, useEffect, useRef, useState } from 'react'
import * as flattedJSON from 'flatted'
import {
  type QQChatPreferences,
  type QQContact,
  type QQFavorite,
  type QQSpace,
  readQQChatStore,
  writeQQChatStore
} from '../../components/qqChatStorage'
import {
  collectActionDirectory,
  mergeDirectory
} from '../../components/qqChatDirectory'
import {
  useClearRobotChatHistoryMutation,
  useLazyRobotChatHistoryQuery,
  useRobotChatSummaryQuery,
  useSaveRobotChatHistoryMutation
} from '../../store/workspaceApi'
import { createRandomID } from '../../lib/randomId'
import {
  type LiveEvent,
  type Conversation,
  type SystemNotification,
  type ActionState,
  type MessageDecoration,
  type ToolRecord,
  type ProfileState,
  type UserProfileState,
  conversationID,
  isBotMessage,
  scopeName
} from '../../components/chatMessageUtils'
import {
  type ActionResult,
  type Upload,
  type PendingAction,
  type StoredHistory,
  type Confirmation,
  type CBPResponse,
  historyDays,
  deviceID,
  cacheIncomingQQImages,
  isMessage,
  resultState,
  resultMessageID,
  profileIdentity,
  mergeSpaces,
  wsURL,
  redact
} from '../../components/liveChatPayloads'

export function useLiveSession({ root }: Pick<{ root: string }, 'root'>) {
  const socket = useRef<WebSocket | null>(null)
  const pendingRef = useRef<Record<string, PendingAction>>({})
  const pendingTimers = useRef<Record<string, number>>({})
  const attachmentInput = useRef<HTMLInputElement | null>(null)
  const [state, setState] = useState<'connecting' | 'connected' | 'failed'>(
    'connecting'
  )
  const [error, setError] = useState('')
  const [events, setEvents] = useState<LiveEvent[]>([])
  const [selected, setSelected] = useState('')
  const selectedConversationRef = useRef('')
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [attachment, setAttachment] = useState<File | null>(null)
  const [pending, setPending] = useState<Record<string, PendingAction>>({})
  const [tools, setTools] = useState<ToolRecord[]>([])
  const [activeAction, setActiveAction] = useState('')
  const [formValues, setFormValues] = useState<Record<string, unknown>>({})
  const [showUnavailable, setShowUnavailable] = useState(false)
  const [historyReadyRoot, setHistoryReadyRoot] = useState('')
  const [activeNav, setActiveNav] = useState<
    | 'messages'
    | 'notifications'
    | 'contacts'
    | 'spaces'
    | 'favorites'
    | 'profile'
    | 'tools'
    | 'audit'
    | 'settings'
  >('messages')
  const [systemNotifications, setSystemNotifications] = useState<
    SystemNotification[]
  >([])
  const [unreadConversationIDs, setUnreadConversationIDs] = useState<
    Record<string, true>
  >({})
  const [rightOpen, setRightOpen] = useState(true)
  const [search, setSearch] = useState('')
  const [favorites, setFavorites] = useState<QQFavorite[]>([])
  const [contacts, setContacts] = useState<QQContact[]>([])
  const [spaces, setSpaces] = useState<QQSpace[]>([])
  const [openedConversations, setOpenedConversations] = useState<
    Conversation[]
  >([])
  const [openedConversationIDs, setOpenedConversationIDs] = useState<string[]>(
    []
  )
  const [preferences, setPreferences] = useState<QQChatPreferences>({
    density: 'comfortable',
    fontSize: 'medium',
    autoProfile: true,
    historyDays: 30,
    favoriteRetention: 'forever',
    rightPanelOpen: true,
    activeNav: 'messages'
  })
  const [profile, setProfile] = useState<ProfileState>({ status: 'idle' })
  const [members, setMembers] = useState<ProfileState>({ status: 'idle' })
  const [roles, setRoles] = useState<ProfileState>({ status: 'idle' })
  const [groupBotState, setGroupBotState] = useState<ProfileState>({
    status: 'idle'
  })
  const [groupMuteSetting, setGroupMuteSetting] = useState<ProfileState>({
    status: 'idle'
  })
  const [joinRequests, setJoinRequests] = useState<ProfileState>({
    status: 'idle'
  })
  const [botProfile, setBotProfile] = useState<UserProfileState>({
    status: 'idle'
  })
  const [userProfile, setUserProfile] = useState<UserProfileState>({
    status: 'idle'
  })
  const [decorations, setDecorations] = useState<
    Record<string, MessageDecoration>
  >({})
  const [typing, setTyping] = useState(false)
  const typingTimer = useRef<number | null>(null)
  const prefetchedGroupInfo = useRef<Record<string, true>>({})
  const groupInfoAttempts = useRef<Record<string, number>>({})
  const groupInfoRetryTimers = useRef<Record<string, number>>({})
  const queuedGroupInfo = useRef<Record<string, true>>({})
  const groupInfoQueue = useRef<LiveEvent[]>([])
  const groupInfoTimer = useRef<number | null>(null)
  const queueGroupInfoReadRef = useRef<(event: LiveEvent) => void>(() => {})
  const [connectionAttempt, setConnectionAttempt] = useState(0)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [loadRobotChatHistory] = useLazyRobotChatHistoryQuery()
  const [saveRobotChatHistory] = useSaveRobotChatHistoryMutation()
  const [clearRobotChatHistory, { isLoading: clearingServerHistory }] =
    useClearRobotChatHistoryMutation()
  const { data: chatSummaryData, refetch: refetchChatSummary } =
    useRobotChatSummaryQuery(undefined, { skip: !root })
  const [serverHistoryReady, setServerHistoryReady] = useState('')
  const botIdentity = profileIdentity(botProfile.data, { name: '机器人' })

  const addSystemNotification = useCallback(
    (title: string, message: string) => {
      setSystemNotifications(current =>
        [
          {
            id: createRandomID(),
            title,
            message,
            createdAt: Date.now()
          },
          ...current
        ].slice(0, 50)
      )
    },
    []
  )

  useEffect(() => {
    selectedConversationRef.current = selected
    if (selected)
      setUnreadConversationIDs(current => {
        if (!current[selected]) return current
        const next = { ...current }
        delete next[selected]
        return next
      })
  }, [selected])

  useEffect(() => {
    if (!error) return
    addSystemNotification('系统提醒', error)
    setError('')
  }, [addSystemNotification, error])

  const cleanupUpload = useCallback(
    async (upload: Upload) => {
      try {
        await fetch('/api/v1/robot/live/upload', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            root,
            deviceId: deviceID,
            uploadId: upload.uploadId
          })
        })
      } catch {
        // The server also expires abandoned files. A network failure must not
        // change a QQ result that has already been confirmed.
      }
    },
    [root]
  )

  const addToolRecord = useCallback(
    (action: string, target: string, state: ActionState, summary: string) => {
      setTools(current =>
        [
          {
            id: createRandomID(),
            action,
            target,
            state,
            summary: String(redact(summary)),
            at: Date.now()
          },
          ...current
        ].slice(0, 100)
      )
    },
    []
  )

  const applyStoredHistory = useCallback((parsed: StoredHistory) => {
    if (!parsed || Date.now() - parsed.savedAt >= historyDays * 86_400_000)
      return
    setEvents(parsed.events.map(event => ({ ...event })))
    setTools(
      parsed.tools.filter(
        item => Date.now() - item.at < historyDays * 86_400_000
      )
    )
    setDrafts(parsed.drafts || {})
    setFavorites(parsed.favorites || [])
    setContacts(parsed.contacts || [])
    setSpaces(mergeSpaces([], parsed.spaces || []))
    setOpenedConversationIDs(parsed.openedConversationIds || [])
    setPreferences(parsed.preferences)
    // “会话资料”曾是持久化侧栏页，现在改为会话抽屉。
    setActiveNav(
      parsed.preferences.activeNav === 'profile'
        ? 'messages'
        : parsed.preferences.activeNav
    )
    setRightOpen(parsed.preferences.rightPanelOpen)
  }, [])

  useEffect(() => {
    if (!root) return
    setHistoryReadyRoot('')
    setServerHistoryReady('')
    setEvents([])
    setTools([])
    setDrafts({})
    setFavorites([])
    setContacts([])
    setSpaces([])
    setOpenedConversationIDs([])
    setOpenedConversations([])
    setSystemNotifications([])
    setUnreadConversationIDs({})
    setBotProfile({ status: 'idle' })
    setUserProfile({ status: 'idle' })
    prefetchedGroupInfo.current = {}
    groupInfoAttempts.current = {}
    for (const timer of Object.values(groupInfoRetryTimers.current))
      window.clearTimeout(timer)
    groupInfoRetryTimers.current = {}
    queuedGroupInfo.current = {}
    groupInfoQueue.current = []
    if (groupInfoTimer.current) {
      window.clearTimeout(groupInfoTimer.current)
      groupInfoTimer.current = null
    }
    try {
      const parsed = readQQChatStore<
        Array<Omit<LiveEvent, 'context'>>,
        ToolRecord
      >(root) as StoredHistory
      applyStoredHistory(parsed)
    } catch {
      /* a corrupt local record is ignored */
    }
    setHistoryReadyRoot(root)
  }, [applyStoredHistory, root])

  // The server snapshot is authoritative when it is newer than the local
  // cache, so the same SQL records follow the user across browsers.
  useEffect(() => {
    if (!root) return
    let cancelled = false
    void loadRobotChatHistory(root)
      .unwrap()
      .then(({ snapshot }) => {
        if (cancelled || !snapshot) return
        const local = readQQChatStore<
          Array<Omit<LiveEvent, 'context'>>,
          ToolRecord
        >(root) as StoredHistory
        const localHasRecords =
          local.events.length > 0 ||
          local.tools.length > 0 ||
          Object.keys(local.drafts || {}).length > 0 ||
          (local.favorites?.length ?? 0) > 0 ||
          (local.contacts?.length ?? 0) > 0 ||
          (local.spaces?.length ?? 0) > 0
        if (!localHasRecords || snapshot.savedAt > local.savedAt) {
          applyStoredHistory(snapshot as unknown as StoredHistory)
          writeQQChatStore(root, snapshot as unknown as StoredHistory)
        }
      })
      .catch(() => {
        /* server record is optional; local cache still works */
      })
      .finally(() => {
        if (!cancelled) setServerHistoryReady(root)
      })
    return () => {
      cancelled = true
    }
  }, [applyStoredHistory, loadRobotChatHistory, root])

  const buildStoredSnapshot = useCallback((): StoredHistory => {
    const retention = preferences.historyDays * 86_400_000
    return {
      savedAt: Date.now(),
      events: events
        .filter(
          event => !event.CreateAt || Date.now() - event.CreateAt < retention
        )
        .map(({ context, ...event }) => {
          void context
          return event
        })
        .slice(-500),
      tools: tools
        .filter(item => Date.now() - item.at < retention)
        .slice(0, 100),
      drafts,
      favorites: favorites.filter(
        item => !item.expiresAt || item.expiresAt > Date.now()
      ),
      contacts,
      spaces,
      openedConversationIds: openedConversationIDs,
      preferences: { ...preferences, activeNav, rightPanelOpen: rightOpen }
    }
  }, [
    activeNav,
    contacts,
    drafts,
    events,
    favorites,
    openedConversationIDs,
    preferences,
    rightOpen,
    spaces,
    tools
  ])

  const latestSnapshotRef = useRef<StoredHistory | null>(null)
  useEffect(() => {
    latestSnapshotRef.current = buildStoredSnapshot()
  })

  useEffect(() => {
    if (!root || historyReadyRoot !== root) return
    writeQQChatStore(root, buildStoredSnapshot())
  }, [buildStoredSnapshot, historyReadyRoot, root])

  // Debounced server mirror keeps the record in SQLite after browser storage
  // is cleared, and lets the settings panel manage it.
  useEffect(() => {
    if (!root || historyReadyRoot !== root || serverHistoryReady !== root)
      return
    const snapshot = buildStoredSnapshot()
    const timer = window.setTimeout(() => {
      void saveRobotChatHistory({ root, snapshot })
        .unwrap()
        .catch(() => {})
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [
    buildStoredSnapshot,
    historyReadyRoot,
    root,
    saveRobotChatHistory,
    serverHistoryReady
  ])

  // Flush the latest snapshot when the chat panel closes or switches robots,
  // so the debounce window never loses the last few messages.
  useEffect(() => {
    return () => {
      const snapshot = latestSnapshotRef.current
      if (snapshot && root)
        void saveRobotChatHistory({ root, snapshot })
          .unwrap()
          .catch(() => {})
    }
  }, [root, saveRobotChatHistory])

  const resolvePending = useCallback(
    (
      requestID: string,
      result: { state: ActionState; summary: string },
      results?: ActionResult[]
    ) => {
      const request = pendingRef.current[requestID]
      if (!request) return
      if (pendingTimers.current[requestID])
        window.clearTimeout(pendingTimers.current[requestID])
      delete pendingTimers.current[requestID]
      const next = { ...pendingRef.current }
      delete next[requestID]
      pendingRef.current = next
      setPending(next)
      request.uploads?.forEach(upload => void cleanupUpload(upload))
      if (request.kind === 'send') {
        setEvents(current =>
          current.map(event =>
            event.MessageId === request.messageID
              ? {
                  ...event,
                  delivery: result.state === 'success' ? 'sent' : 'failed',
                  serverMessageID:
                    result.state === 'success'
                      ? resultMessageID(results)
                      : undefined
                }
              : event
          )
        )
      }
      if (request.kind === 'delete' && result.state === 'success')
        setEvents(current =>
          current.filter(event => event.MessageId !== request.messageID)
        )
      request.onResult?.(results || [], result.state, result.summary)
      if (
        result.state === 'success' &&
        ['member.list', 'me.guilds', 'guild.list', 'channel.list'].includes(
          request.action
        )
      ) {
        const directory = collectActionDirectory(
          request.action,
          results?.[0]?.data
        )
        if (directory.contacts.length)
          setContacts(current =>
            mergeDirectory(
              current,
              directory.contacts,
              item => item.id,
              item => item.lastInteractionAt
            )
          )
        if (directory.spaces.length)
          setSpaces(current => mergeSpaces(current, directory.spaces))
      }
      if (request.kind !== 'send' && !request.quiet)
        addToolRecord(
          request.action,
          request.target || scopeName('global'),
          result.state,
          result.summary
        )
      if (result.state !== 'success' && !request.quiet) setError(result.summary)
    },
    [addToolRecord, cleanupUpload]
  )

  useEffect(() => {
    if (!root) return
    let closed = false
    setState('connecting')
    setError('')
    const connection = new WebSocket(wsURL(root))
    socket.current = connection
    connection.onopen = () => !closed && setState('connected')
    const handlePayload = (payload: CBPResponse) => {
      const isResponse =
        payload.protocol === 'cbp' && payload.type === 'action.res'
      if (isResponse) {
        const requestID = payload.replyTo || payload.actionId
        if (!requestID || !pendingRef.current[requestID]) return
        const results = Array.isArray(payload.payload)
          ? payload.payload
          : payload.payload?.results
        resolvePending(requestID, resultState(results, payload.error), results)
        return
      }
      const body = Array.isArray(payload.payload) ? undefined : payload.payload
      const event =
        payload.protocol === 'cbp' && payload.type === 'event'
          ? body?.event
          : undefined
      if (event && isMessage(event)) {
        const received = { ...event, context: event }
        setEvents(current => [...current.slice(-499), received])
        void cacheIncomingQQImages(root, event).then(cachedEvent => {
          if (!cachedEvent) return
          const cached = { ...cachedEvent, context: cachedEvent }
          setEvents(current =>
            current.map(item => (item === received ? cached : item))
          )
        })
        queueGroupInfoReadRef.current(received)
        const receivedConversationID = conversationID(received)
        if (
          !isBotMessage(received) &&
          receivedConversationID !== selectedConversationRef.current
        )
          setUnreadConversationIDs(current => ({
            ...current,
            [receivedConversationID]: true
          }))
      }
    }
    connection.onmessage = message => {
      try {
        handlePayload(flattedJSON.parse(String(message.data)) as CBPResponse)
      } catch {
        setError('收到无法识别的 QQ Bot 响应，操作未被标记为成功。')
      }
    }
    let disconnectReported = false
    const reportDisconnect = (message: string) => {
      if (disconnectReported) return
      disconnectReported = true
      addSystemNotification('QQ Bot 当前未连接', message)
    }
    connection.onerror = () => {
      if (closed) return
      setState('failed')
      reportDisconnect('无法连接到已登录机器人的 CBP 服务。')
    }
    connection.onclose = event => {
      if (closed) return
      setState('failed')
      reportDisconnect(event.reason || '在线连接已断开。请确认机器人仍在运行。')
    }
    return () => {
      closed = true
      Object.values(pendingTimers.current).forEach(timer =>
        window.clearTimeout(timer)
      )
      pendingTimers.current = {}
      if (groupInfoTimer.current) {
        window.clearTimeout(groupInfoTimer.current)
        groupInfoTimer.current = null
      }
      connection.close(1000, 'window closed')
      if (socket.current === connection) socket.current = null
    }
  }, [addSystemNotification, connectionAttempt, resolvePending, root])

  const reconnect = () => {
    setError('')
    setState('connecting')
    setConnectionAttempt(current => current + 1)
  }
  return {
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
    pending,
    setProfile,
    setMembers,
    setUserProfile,
    setActiveNav,
    setRightOpen,
    setRoles,
    setGroupBotState,
    setGroupMuteSetting,
    setJoinRequests,
    preferences,
    setFavorites,
    setOpenedConversationIDs,
    setOpenedConversations,
    drafts,
    setTools,
    setSystemNotifications,
    setUnreadConversationIDs,
    clearRobotChatHistory,
    refetchChatSummary,
    chatSummaryData,
    setPreferences,
    activeNav,
    rightOpen,
    search,
    setSearch,
    reconnect,
    systemNotifications,
    unreadConversationIDs,
    attachmentInput,
    decorations,
    favorites,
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
    tools,
    clearingServerHistory,
    confirmation
  } as const
}
