import { useCallback, useEffect, useEffectEvent } from 'react'
import {
  isActionAvailable,
  qqActionCatalog
} from '../../components/qqActionCatalog'
import { type QQSpace } from '../../components/qqChatStorage'
import {
  collectActionDirectory,
  mergeDirectory,
  recordText,
  resultItems
} from '../../components/qqChatDirectory'
import {
  type LiveEvent,
  type ProfileState,
  qqTarget,
  isBotMessage,
  eventUserID,
  scopeName
} from '../../components/chatMessageUtils'
import {
  profileIdentity,
  spaceIdentity,
  isPlaceholderSpace,
  mergeSpaces,
  initialValues,
  valuesToInput
} from '../../components/liveChatPayloads'
import { useLiveSession } from './useLiveSession'
import { useLiveMessages } from './useLiveMessages'

export function useLiveManagement(
  {
    currentEvent,
    isQQ,
    callAction,
    messages
  }: Pick<
    ReturnType<typeof useLiveMessages>,
    'currentEvent' | 'isQQ' | 'callAction' | 'messages'
  >,
  {
    setProfile,
    setSpaces,
    prefetchedGroupInfo,
    setMembers,
    setContacts,
    setUserProfile,
    setActiveAction,
    setFormValues,
    setActiveNav,
    setRightOpen,
    setRoles,
    setGroupBotState,
    setGroupMuteSetting,
    setJoinRequests,
    preferences,
    selected
  }: Pick<
    ReturnType<typeof useLiveSession>,
    | 'setProfile'
    | 'setSpaces'
    | 'prefetchedGroupInfo'
    | 'setMembers'
    | 'setContacts'
    | 'setUserProfile'
    | 'setActiveAction'
    | 'setFormValues'
    | 'setActiveNav'
    | 'setRightOpen'
    | 'setRoles'
    | 'setGroupBotState'
    | 'setGroupMuteSetting'
    | 'setJoinRequests'
    | 'preferences'
    | 'selected'
  >
) {
  const refreshProfile = () => {
    if (!currentEvent || !isQQ) {
      setProfile({
        status: 'unavailable',
        message: '请先选择一个 QQ 会话后再读取资料。'
      })
      return
    }
    const scope = qqTarget(currentEvent).scope
    if (scope === 'c2c') {
      setProfile({
        status: 'unavailable',
        message: '当前 QQ Bot Action 未提供可读取私聊对方资料的接口。'
      })
      return
    }
    const action = scope === 'group' ? 'group.info' : 'channel.info'
    const definition = qqActionCatalog.find(item => item.id === action)
    if (!definition) {
      setProfile({
        status: 'unavailable',
        message: '当前适配器未注册此会话的资料读取能力。'
      })
      return
    }
    setProfile({ status: 'loading' })
    const requestID = callAction(
      action,
      valuesToInput(
        definition,
        initialValues(definition, currentEvent),
        currentEvent
      ),
      {
        kind: 'profile',
        action,
        target: `${scopeName(scope)} ${qqTarget(currentEvent).targetId}`,
        onResult: (results, nextState, summary) => {
          if (nextState === 'success') {
            const target = qqTarget(currentEvent)
            const hydrated = spaceIdentity(results, {
              id: `channel:${target.scope}:${target.targetId}`,
              label:
                currentEvent.ChannelName ||
                `${scopeName(target.scope)} ${target.targetId}`,
              avatar:
                target.scope === 'group'
                  ? undefined
                  : currentEvent.ChannelAvatar,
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
            setProfile({
              status: 'ready',
              data: results[0]?.data,
              updatedAt: Date.now()
            })
            return
          }
          setProfile({
            status: nextState === 'timeout' ? 'failed' : 'unavailable',
            message: summary,
            updatedAt: Date.now()
          })
        }
      }
    )
    if (!requestID)
      setProfile({ status: 'failed', message: '资料请求未能发出。' })
  }

  const refreshMembers = useCallback(() => {
    if (!currentEvent || !isQQ) {
      setMembers({
        status: 'unavailable',
        message: '请先选择 QQ 群或频道会话。'
      })
      return
    }
    const scope = qqTarget(currentEvent).scope
    const fallbackToKnownSpeakers = (message: string) => {
      const known = new Map<string, Record<string, unknown>>()
      for (const event of messages) {
        if (isBotMessage(event)) continue
        const userID = eventUserID(event)
        if (!userID) continue
        known.set(userID, {
          user_id: userID,
          nick: event.UserName || userID,
          avatar: event.UserAvatar
        })
      }
      const listed = [...known.values()]
      setMembers({
        status: 'ready',
        data: listed,
        message,
        updatedAt: Date.now()
      })
      if (listed.length)
        setContacts(current =>
          mergeDirectory(
            current,
            listed.map(item => ({
              id: `user:${String(item.user_id)}`,
              label: String(item.nick),
              avatar: typeof item.avatar === 'string' ? item.avatar : undefined,
              source: 'conversation' as const,
              lastInteractionAt: Date.now()
            })),
            item => item.id,
            item => item.lastInteractionAt
          )
        )
    }
    const definition = qqActionCatalog.find(item => item.id === 'member.list')
    if (!definition || !isActionAvailable(definition, scope)) {
      fallbackToKnownSpeakers('已根据当前会话的已知发言者生成成员列表。')
      return
    }
    setMembers({ status: 'loading' })
    const requestID = callAction(
      definition.id,
      valuesToInput(
        definition,
        initialValues(definition, currentEvent),
        currentEvent
      ),
      {
        kind: 'profile',
        action: definition.id,
        target: `${scopeName(scope)} ${qqTarget(currentEvent).targetId}`,
        onResult: (results, nextState, summary) => {
          if (nextState !== 'success') {
            setMembers({
              status: nextState === 'timeout' ? 'failed' : 'unavailable',
              message: summary,
              updatedAt: Date.now()
            })
            return
          }
          const listed = resultItems(results[0]?.data)
          setMembers({ status: 'ready', data: listed, updatedAt: Date.now() })
          const directory = collectActionDirectory(
            'member.list',
            results[0]?.data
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
        }
      }
    )
    if (!requestID)
      setMembers({ status: 'failed', message: '成员列表请求未能发出。' })
  }, [callAction, currentEvent, isQQ, messages, setContacts, setMembers])

  const refreshUserProfile = (event: LiveEvent) => {
    const userID = eventUserID(event)
    if (!userID || isBotMessage(event)) return
    const scope = currentEvent && isQQ ? qqTarget(currentEvent).scope : ''
    if (scope === 'group') {
      const definition = qqActionCatalog.find(
        item => item.id === 'group.member.info'
      )
      if (!definition || !currentEvent) return
      setUserProfile({
        status: 'loading',
        label: event.UserName || userID,
        userID
      })
      const requestID = callAction(
        definition.id,
        valuesToInput(definition, { memberOpenId: userID }, currentEvent),
        {
          kind: 'profile',
          action: definition.id,
          target: `群成员 ${event.UserName || userID}`,
          onResult: (results, nextState, summary) => {
            if (nextState === 'success') {
              const identity = profileIdentity(results[0]?.data, {
                name: event.UserName || userID,
                avatar: event.UserAvatar
              })
              setContacts(current =>
                mergeDirectory(
                  current,
                  [
                    {
                      id: `user:${userID}`,
                      label: identity.name,
                      avatar: identity.avatar,
                      source: 'member',
                      lastInteractionAt: Date.now()
                    }
                  ],
                  item => item.id,
                  item => item.lastInteractionAt
                )
              )
              setUserProfile({
                status: 'ready',
                data: results[0]?.data,
                label: identity.name,
                userID,
                updatedAt: Date.now()
              })
              return
            }
            setUserProfile({
              status: nextState === 'timeout' ? 'failed' : 'unavailable',
              message: summary,
              label: event.UserName || userID,
              userID,
              updatedAt: Date.now()
            })
          }
        }
      )
      if (!requestID)
        setUserProfile({
          status: 'failed',
          message: '成员资料请求未能发出。',
          label: event.UserName || userID,
          userID
        })
      return
    }
    if (scope === 'channel' || scope === 'direct') {
      const definition = qqActionCatalog.find(item => item.id === 'member.info')
      if (!definition || !currentEvent) return
      setUserProfile({
        status: 'loading',
        label: event.UserName || userID,
        userID
      })
      const requestID = callAction(
        definition.id,
        valuesToInput(definition, { userId: userID }, currentEvent),
        {
          kind: 'profile',
          action: definition.id,
          target: `频道成员 ${event.UserName || userID}`,
          onResult: (results, nextState, summary) => {
            if (nextState === 'success') {
              const identity = profileIdentity(results[0]?.data, {
                name: event.UserName || userID,
                avatar: event.UserAvatar
              })
              setContacts(current =>
                mergeDirectory(
                  current,
                  [
                    {
                      id: `user:${userID}`,
                      label: identity.name,
                      avatar: identity.avatar,
                      source: 'member',
                      lastInteractionAt: Date.now()
                    }
                  ],
                  item => item.id,
                  item => item.lastInteractionAt
                )
              )
              setUserProfile({
                status: 'ready',
                data: results[0]?.data,
                label: identity.name,
                userID,
                updatedAt: Date.now()
              })
              return
            }
            setUserProfile({
              status: nextState === 'timeout' ? 'failed' : 'unavailable',
              message: summary,
              label: event.UserName || userID,
              userID,
              updatedAt: Date.now()
            })
          }
        }
      )
      if (!requestID)
        setUserProfile({
          status: 'failed',
          message: '成员资料请求未能发出。',
          label: event.UserName || userID,
          userID
        })
      return
    }
    setUserProfile({
      status: 'unavailable',
      message: '当前 QQ Bot Action 未提供私聊对方的完整资料读取接口。',
      label: event.UserName || userID,
      userID
    })
  }

  const refreshChannelList = () => {
    if (
      !currentEvent ||
      !isQQ ||
      !['channel', 'direct'].includes(qqTarget(currentEvent).scope)
    )
      return
    const definition = qqActionCatalog.find(item => item.id === 'channel.list')
    if (!definition) return
    callAction(
      definition.id,
      valuesToInput(
        definition,
        initialValues(definition, currentEvent),
        currentEvent
      ),
      {
        kind: 'profile',
        action: definition.id,
        target: `${scopeName(qqTarget(currentEvent).scope)} ${qqTarget(currentEvent).targetId}`
      }
    )
  }

  const manageMember = (
    userID: string,
    actionID:
      | 'member.info'
      | 'member.mute'
      | 'member.ban'
      | 'member.kick'
      | 'permission.get'
      | 'permission.set'
      | 'role.assign'
      | 'role.remove'
  ) => {
    const definition = qqActionCatalog.find(item => item.id === actionID)
    if (!definition) return
    setActiveAction(actionID)
    setFormValues({
      ...initialValues(definition, currentEvent),
      UserId: userID,
      userId: userID
    })
    setActiveNav('tools')
    setRightOpen(true)
  }

  const manageRole = (
    roleID: string,
    actionID: 'role.create' | 'role.update' | 'role.delete'
  ) => {
    const definition = qqActionCatalog.find(item => item.id === actionID)
    if (!definition) return
    setActiveAction(actionID)
    setFormValues({
      ...initialValues(definition, currentEvent),
      ...(roleID ? { RoleId: roleID } : {})
    })
    setActiveNav('tools')
    setRightOpen(true)
  }

  const refreshRoles = () => {
    if (
      !currentEvent ||
      !isQQ ||
      !['channel', 'direct'].includes(qqTarget(currentEvent).scope)
    )
      return
    const definition = qqActionCatalog.find(item => item.id === 'role.list')
    if (!definition) return
    setRoles({ status: 'loading' })
    const requestID = callAction(
      definition.id,
      valuesToInput(
        definition,
        initialValues(definition, currentEvent),
        currentEvent
      ),
      {
        kind: 'profile',
        action: definition.id,
        target: `${scopeName(qqTarget(currentEvent).scope)} ${qqTarget(currentEvent).targetId}`,
        onResult: (results, nextState, summary) =>
          setRoles(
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
    )
    if (!requestID)
      setRoles({ status: 'failed', message: '身份组列表请求未能发出。' })
  }

  const refreshGroupManagement = () => {
    if (!currentEvent || !isQQ || qqTarget(currentEvent).scope !== 'group')
      return
    const request = (
      actionID:
        'group.botState' | 'group.mute.setting' | 'group.joinRequest.list',
      setState: React.Dispatch<React.SetStateAction<ProfileState>>
    ) => {
      const definition = qqActionCatalog.find(item => item.id === actionID)
      if (!definition) return
      setState({ status: 'loading' })
      callAction(
        actionID,
        valuesToInput(
          definition,
          initialValues(definition, currentEvent),
          currentEvent
        ),
        {
          kind: 'profile',
          action: actionID,
          target: `群 ${qqTarget(currentEvent).targetId}`,
          onResult: (results, nextState, summary) =>
            setState(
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
      )
    }
    request('group.botState', setGroupBotState)
    request('group.mute.setting', setGroupMuteSetting)
    request('group.joinRequest.list', setJoinRequests)
  }

  const manageJoinRequest = (
    item: Record<string, unknown>,
    approve: boolean
  ) => {
    const definition = qqActionCatalog.find(
      action => action.id === 'group.joinRequest.approve'
    )
    if (!definition) return
    setActiveAction(definition.id)
    setFormValues({
      ...initialValues(definition, currentEvent),
      memberOpenId: recordText(item, [
        'member_openid',
        'user_id',
        'userId',
        'openid'
      ]),
      joinRequestId: recordText(item, [
        'join_request_id',
        'joinRequestId',
        'id'
      ]),
      op: approve ? 'approve' : 'decline'
    })
    setActiveNav('tools')
    setRightOpen(true)
  }

  const manageChannel = (
    channelID: string,
    actionID:
      | 'channel.create'
      | 'channel.update'
      | 'channel.delete'
      | 'channel.announce'
  ) => {
    const definition = qqActionCatalog.find(item => item.id === actionID)
    if (!definition) return
    setActiveAction(actionID)
    setFormValues({
      ...initialValues(definition, currentEvent),
      ChannelId: channelID,
      channelId: channelID
    })
    setActiveNav('tools')
    setRightOpen(true)
  }

  const refreshSelectedConversation = useEffectEvent(() => {
    setProfile({ status: 'idle' })
    setMembers({ status: 'idle' })
    setRoles({ status: 'idle' })
    setGroupBotState({ status: 'idle' })
    setGroupMuteSetting({ status: 'idle' })
    setJoinRequests({ status: 'idle' })
    setUserProfile({ status: 'idle' })
    if (currentEvent && isQQ) refreshMembers()
    if (preferences.autoProfile && currentEvent && isQQ) {
      refreshProfile()
      refreshRoles()
      refreshGroupManagement()
      refreshChannelList()
      const user = messages.find(
        event => !isBotMessage(event) && eventUserID(event)
      )
      if (user) refreshUserProfile(user)
    }
  })

  // Read the latest messages without refreshing profiles on every incoming message.
  useEffect(() => {
    refreshSelectedConversation()
  }, [selected, preferences.autoProfile])
  return {
    refreshMembers,
    refreshProfile,
    refreshUserProfile,
    manageMember,
    manageChannel,
    refreshRoles,
    manageRole,
    manageJoinRequest
  } as const
}
