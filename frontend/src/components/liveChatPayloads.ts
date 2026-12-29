import * as flattedJSON from 'flatted'
import { type QQActionDefinition } from './qqActionCatalog'
import {
  type QQChatPreferences,
  type QQContact,
  type QQFavorite,
  type QQSpace
} from './qqChatStorage'
import {
  extractQQGroupIdentity,
  findIdentityRecord,
  qqGroupAvatarSource,
  recordText
} from './qqChatDirectory'
import { createRandomID } from '../lib/randomId'
import {
  type LiveEvent,
  type Conversation,
  type ActionState,
  type ToolRecord,
  normalizeImageSource,
  imageSourceFromValue,
  imageSegmentsFromEvent,
  qqTarget,
  conversationID,
  type QQIdentity,
  scopeName
} from './chatMessageUtils'

export type ActionResult = { code?: number; message?: string; data?: unknown }
export type Upload = {
  uploadId: string
  path: string
  filename: string
  size: number
  mimeType: string
}
export type PendingAction = {
  kind: 'send' | 'delete' | 'typing' | 'tool' | 'profile'
  action: string
  messageID?: string
  uploads?: Upload[]
  target?: string
  quiet?: boolean
  onResult?: (
    results: ActionResult[],
    state: ActionState,
    summary: string
  ) => void
}
export type StoredHistory = {
  savedAt: number
  events: Array<Omit<LiveEvent, 'context'>>
  tools: ToolRecord[]
  drafts: Record<string, string>
  favorites: QQFavorite[]
  contacts: QQContact[]
  spaces: QQSpace[]
  openedConversationIds: string[]
  preferences: QQChatPreferences
}
export type Confirmation = {
  title: string
  message: string
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => void
}

export function chatErrorMessage(reason: unknown, fallback: string) {
  if (reason instanceof Error && reason.message) return reason.message
  if (typeof reason === 'string' && reason) return reason
  if (reason && typeof reason === 'object') {
    const value = reason as {
      data?: { error?: unknown } | string
      error?: unknown
      message?: unknown
    }
    const data = value.data
    if (typeof data === 'string' && data) return data
    if (
      data &&
      typeof data === 'object' &&
      typeof data.error === 'string' &&
      data.error
    )
      return data.error
    if (typeof value.error === 'string' && value.error) return value.error
    if (typeof value.message === 'string' && value.message) return value.message
  }
  return fallback
}
export type CBPResponse = {
  protocol?: string
  type?: string
  id?: string
  replyTo?: string
  actionId?: string
  error?: unknown
  payload?: { event?: LiveEvent; results?: ActionResult[] } | ActionResult[]
}

export const historyDays = 30
export const requestTimeout = 20_000
export const deviceID = `alemonx-live-${createRandomID()}`
export const uploadActions = new Set([
  'file.send.channel',
  'file.send.user',
  'media.send',
  'media.upload',
  'media.upload.chunked'
])

function isTemporaryQQImageSource(source: string) {
  try {
    const host = new URL(source).hostname.toLowerCase()
    return (
      host === 'multimedia.nt.qq.com.cn' ||
      host === 'qpic.cn' ||
      host.endsWith('.qpic.cn') ||
      host === 'qq.com' ||
      host.endsWith('.qq.com') ||
      host === 'qq.com.cn' ||
      host.endsWith('.qq.com.cn')
    )
  } catch {
    return false
  }
}

function replaceEventImageSources(
  event: LiveEvent,
  replacements: Map<string, string>
) {
  const cloned = flattedJSON.parse(
    flattedJSON.stringify(event)
  ) as unknown as LiveEvent
  const visited = new Set<object>()
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object' || visited.has(node)) return
    visited.add(node)
    if (Array.isArray(node)) {
      for (let index = 0; index < node.length; index += 1) {
        const value = node[index]
        if (typeof value === 'string' && replacements.has(value))
          node[index] = replacements.get(value)
        else visit(value)
      }
      return
    }
    const record = node as Record<string, unknown>
    for (const [key, value] of Object.entries(record)) {
      if (typeof value === 'string' && replacements.has(value))
        record[key] = replacements.get(value)
      else visit(value)
    }
  }
  visit(cloned)
  return cloned
}

export async function cacheIncomingQQImages(root: string, event: LiveEvent) {
  const sources = [
    ...new Set(
      imageSegmentsFromEvent(event)
        .map(segment => imageSourceFromValue(segment.value, segment.options))
        .filter(source => source && isTemporaryQQImageSource(source))
    )
  ]
  if (!sources.length) return undefined
  const replacements = new Map<string, string>()
  await Promise.all(
    sources.map(async source => {
      try {
        const response = await fetch('/api/v1/robot/chat/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ root, url: source })
        })
        if (!response.ok) return
        const payload = (await response.json()) as { url?: unknown }
        if (typeof payload.url === 'string' && payload.url)
          replacements.set(source, payload.url)
      } catch {
        // The original URL remains available for the current render attempt.
      }
    })
  )
  return replacements.size
    ? replaceEventImageSources(event, replacements)
    : undefined
}

export function isMessage(event: LiveEvent) {
  return (
    event.name === 'message.create' || event.name === 'private.message.create'
  )
}

function errorText(error: unknown) {
  if (typeof error === 'string') return error
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  )
    return String((error as { message: string }).message)
  return 'QQ Bot 未能完成这项操作。'
}

export function resultState(
  results: ActionResult[] | undefined,
  error?: unknown
): { state: ActionState; summary: string } {
  if (error) return { state: 'failed', summary: errorText(error) }
  if (!results?.length)
    return { state: 'failed', summary: 'QQ Bot 未返回可确认的结果。' }
  const firstNonSuccess = results.find(item => item.code !== 2000)
  if (!firstNonSuccess)
    return {
      state: 'success',
      summary: results[0]?.message || 'QQ 已确认完成。'
    }
  return {
    state: firstNonSuccess.code === 2100 ? 'warning' : 'failed',
    summary:
      firstNonSuccess.message || `QQ 返回状态 ${firstNonSuccess.code ?? '未知'}`
  }
}

export function resultMessageID(results: ActionResult[] | undefined) {
  for (const result of results ?? []) {
    if (!result.data || typeof result.data !== 'object') continue
    const data = result.data as Record<string, unknown>
    for (const key of ['id', 'message_id', 'MessageId'])
      if (typeof data[key] === 'string' && data[key]) return data[key] as string
  }
  return ''
}

export function hasRawSendContext(event?: LiveEvent) {
  return Boolean(event?.context?._tag)
}

function qqLogoID(value: string) {
  const trimmed = value.trim()
  return /^\d{5,}$/.test(trimmed) ? trimmed : ''
}

function groupAvatarFromRecord(record: Record<string, unknown>) {
  return extractQQGroupIdentity(record).avatar || ''
}

export function safeGroupAvatarSource(value: unknown) {
  const source = normalizeImageSource(value)
  return qqGroupAvatarSource(source)
}

function botAvatarFromRecord(record: Record<string, unknown>) {
  const uin = qqLogoID(
    recordText(record, ['uin', 'qq', 'qq_number', 'self_id', 'selfId'])
  )
  if (uin)
    return `https://q.qlogo.cn/headimg_dl?dst_uin=${uin}&spec=640&img_type=png`
  const appID = recordText(record, ['appid', 'app_id', 'bot_appid', 'botAppid'])
  const userID = recordText(record, [
    'openid',
    'open_id',
    'user_openid',
    'user_id',
    'bot_openid',
    'bot_id'
  ])
  return appID && userID ? `https://q.qlogo.cn/qqapp/${appID}/${userID}/0` : ''
}

function identityRecord(data: unknown) {
  return findIdentityRecord(data, [
    'group_name',
    'group_num',
    'nick',
    'nickname',
    'display_name',
    'username',
    'user_name',
    'bot_name',
    'guild_name',
    'channel_name',
    'avatar',
    'avatar_url',
    'openid',
    'user_id',
    'uin',
    'qq'
  ])
}

export function profileIdentity(
  data: unknown,
  fallback: QQIdentity
): QQIdentity {
  const record = identityRecord(data)
  if (!record) return fallback
  const avatar =
    normalizeImageSource(
      recordText(record, [
        'avatar',
        'avatar_url',
        'head_url',
        'headurl',
        'user_avatar',
        'portrait'
      ])
    ) ||
    botAvatarFromRecord(record) ||
    fallback.avatar
  return {
    name:
      recordText(record, [
        'nick',
        'nickname',
        'display_name',
        'username',
        'user_name',
        'bot_name',
        'botName',
        'name'
      ]) || fallback.name,
    avatar
  }
}

export function spaceIdentity(data: unknown, fallback: QQSpace): QQSpace {
  const record = identityRecord(data)
  if (!record)
    return {
      ...fallback,
      avatar:
        fallback.scope === 'group'
          ? safeGroupAvatarSource(fallback.avatar) || undefined
          : fallback.avatar
    }
  const groupIdentity =
    fallback.scope === 'group' ? extractQQGroupIdentity(data) : undefined
  const explicitAvatar = recordText(record, [
    'avatar',
    'avatar_url',
    'icon',
    'icon_url',
    'group_avatar',
    'guild_icon',
    'channel_avatar'
  ])
  const avatar =
    fallback.scope === 'group'
      ? groupIdentity?.avatar ||
        groupAvatarFromRecord(record) ||
        safeGroupAvatarSource(explicitAvatar) ||
        safeGroupAvatarSource(fallback.avatar)
      : normalizeImageSource(explicitAvatar) || fallback.avatar
  return {
    ...fallback,
    label:
      groupIdentity?.name ||
      recordText(record, [
        'name',
        'groupName',
        'group_name',
        'group_num',
        'group_number',
        'guild_name',
        'guildName',
        'channel_name',
        'channelName',
        'title'
      ]) ||
      fallback.label,
    avatar,
    updatedAt: Date.now()
  }
}

function spaceTargetID(space: QQSpace) {
  return space.id.replace(/^channel:(?:group|channel|direct):/, '')
}

export function isPlaceholderSpace(space: QQSpace) {
  const targetID = spaceTargetID(space)
  const label = space.label.trim()
  return (
    !label ||
    label === targetID ||
    label === `${scopeName(space.scope)} ${targetID}` ||
    (space.scope === 'group' && /^[A-Za-z0-9_-]{20,}$/.test(label))
  )
}

export function mergeSpaces(current: QQSpace[], incoming: QQSpace[]) {
  const normalizeSpace = (space: QQSpace): QQSpace => ({
    ...space,
    avatar:
      space.scope === 'group'
        ? safeGroupAvatarSource(space.avatar) || undefined
        : space.avatar
  })
  const merged = new Map(current.map(item => [item.id, normalizeSpace(item)]))
  for (const item of incoming) {
    const space = normalizeSpace(item)
    const old = merged.get(space.id)
    if (!old) {
      merged.set(space.id, space)
      continue
    }
    const oldPlaceholder = isPlaceholderSpace(old)
    const nextPlaceholder = isPlaceholderSpace(space)
    if (!nextPlaceholder && oldPlaceholder) {
      merged.set(space.id, space)
      continue
    }
    if (!oldPlaceholder && nextPlaceholder) {
      merged.set(space.id, {
        ...space,
        label: old.label,
        avatar: old.avatar || space.avatar,
        source: old.source
      })
      continue
    }
    if (old.updatedAt <= space.updatedAt) merged.set(space.id, space)
  }
  return [...merged.values()]
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, 200)
}

export function messageFormat(text: string, contacts: QQContact[]) {
  const mentionable = contacts
    .filter(contact => contact.id.startsWith('user:') && contact.label.trim())
    .sort((left, right) => right.label.length - left.label.length)
  if (!mentionable.length) return [{ type: 'Text', value: text }]
  const escaped = mentionable.map(contact =>
    contact.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  )
  const matcher = new RegExp(`@(${escaped.join('|')})(?![^\\s])`, 'g')
  const format: Array<Record<string, unknown>> = []
  let cursor = 0
  for (const match of text.matchAll(matcher)) {
    const index = match.index ?? 0
    if (index > cursor)
      format.push({ type: 'Text', value: text.slice(cursor, index) })
    const contact = mentionable.find(item => item.label === match[1])
    format.push(
      contact
        ? {
            type: 'Mention',
            value: contact.id.slice('user:'.length),
            options: { belong: 'user' }
          }
        : { type: 'Text', value: match[0] }
    )
    cursor = index + match[0].length
  }
  if (cursor < text.length)
    format.push({ type: 'Text', value: text.slice(cursor) })
  return format.length ? format : [{ type: 'Text', value: text }]
}

export function makeDirectConversation(contact: QQContact): Conversation {
  const userID = contact.id.replace(/^user:/, '')
  const event: LiveEvent = {
    name: 'private.message.create',
    Platform: 'qq-bot',
    UserId: userID,
    OpenId: `C2C:${userID}`,
    UserName: contact.label,
    UserAvatar: contact.avatar
  }
  return {
    id: conversationID(event),
    label: contact.label,
    avatar: contact.avatar,
    private: true,
    event,
    updatedAt: contact.lastInteractionAt,
    synthetic: true
  }
}

export function wsURL(root: string) {
  const token = btoa(
    Array.from(new TextEncoder().encode(root), value =>
      String.fromCharCode(value)
    ).join('')
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${scheme}//${location.host}/api/v1/robot/live/${token}/?${new URLSearchParams({ deviceId: deviceID })}`
}

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      /(token|secret|password|authorization|file_data)/i.test(key)
        ? '[已脱敏]'
        : key,
      redact(item)
    ])
  )
}

export async function fileData(file: File) {
  const bytes = await file.arrayBuffer()
  let text = ''
  for (const value of new Uint8Array(bytes)) text += String.fromCharCode(value)
  return `base64://${btoa(text)}`
}

function parseJSONValue(value: unknown, label: string) {
  if (!value || typeof value !== 'string') return value
  const text = value.trim()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${label} 不是有效 JSON。`)
  }
}

function keyboardPayload(value: unknown) {
  if (!value) return undefined
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return undefined
    if (!/^[{[]/.test(text)) return { content: text }
    const parsed = parseJSONValue(text, '按钮 Keyboard JSON')
    if (!parsed || typeof parsed !== 'object') return { content: parsed }
    const record = parsed as Record<string, unknown>
    return 'content' in record || 'id' in record || 'template_id' in record
      ? record
      : { content: record }
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    return 'content' in record || 'id' in record || 'template_id' in record
      ? record
      : { content: record }
  }
  return { content: value }
}

export function initialValues(action: QQActionDefinition, event?: LiveEvent) {
  const values: Record<string, unknown> = {}
  for (const field of action.fields) {
    if (field.kind === 'boolean') values[field.key] = false
    if (field.key === 'ChannelId') values[field.key] = event?.ChannelId || ''
    if (field.key === 'UserId') values[field.key] = event?.UserId || ''
    if (field.key === 'memberOpenId') values[field.key] = event?.UserId || ''
    if (field.key === 'targetId')
      values[field.key] = qqTarget(event ?? {}).targetId
    if (field.key === 'targetScope')
      values[field.key] = qqTarget(event ?? {}).scope
    if (field.key === 'input_type') values[field.key] = '1'
    if (field.key === 'file_type') values[field.key] = '1'
    if (field.key === 'type') values[field.key] = 'image'
    if (field.key === 'code') values[field.key] = '0'
    if (field.key === 'stream_interval') values[field.key] = '300'
  }
  return values
}

export function valuesToInput(
  action: QQActionDefinition,
  values: Record<string, unknown>,
  event?: LiveEvent
): Record<string, unknown> {
  const params: Record<string, unknown> = {}
  const input: Record<string, unknown> = event
    ? { event: event.context ?? event, target: qqTarget(event) }
    : {}
  for (const field of action.fields) {
    const raw = values[field.key]
    if (raw === undefined || raw === '') continue
    if (field.kind === 'file') continue
    if (field.key === 'formatText') {
      params.content = String(raw)
      params.format = [{ type: 'Text', value: String(raw) }]
      continue
    }
    if (field.key === 'markdown') {
      const markdown = String(raw).trim()
      if (markdown) {
        params.markdown = /^[{[]/.test(markdown)
          ? parseJSONValue(markdown, field.label)
          : { content: markdown }
        if (!params.msg_type) params.msg_type = 2
      }
      continue
    }
    if (field.key === 'keyboard') {
      const keyboard = keyboardPayload(raw)
      if (keyboard) {
        params.keyboard = keyboard
        if (!params.msg_type) params.msg_type = 2
      }
      continue
    }
    if (field.key === 'replyId') {
      params.message_reference = {
        message_id: String(raw),
        ignore_get_message_error: true
      }
      continue
    }
    if (field.key === 'targetId' || field.key === 'targetScope') continue
    if (field.key === 'members') {
      params.members = String(raw)
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => {
          const [op, member_openid, mute_expire_at] = line
            .split(',')
            .map(item => item.trim())
          return {
            op,
            member_openid,
            ...(mute_expire_at ? { mute_expire_at } : {})
          }
        })
      continue
    }
    if (field.kind === 'csv') {
      params[field.key] = String(raw)
        .split(/[\n,]/)
        .map(item => item.trim())
        .filter(Boolean)
      continue
    }
    if (
      field.kind === 'number' ||
      ['code', 'input_type', 'file_type', 'stream_interval'].includes(field.key)
    ) {
      params[field.key] = Number(raw)
      continue
    }
    if (field.kind === 'boolean') {
      params[field.key] = Boolean(raw)
      continue
    }
    params[field.key] = raw
  }
  if (action.id === 'message.send.channel') {
    input.ChannelId = values.ChannelId || event?.ChannelId || ''
  } else if (action.id === 'message.send.user') {
    input.UserId = values.UserId || event?.UserId || ''
  } else if (action.id === 'message.send.target') {
    input.target = {
      scope: values.targetScope || qqTarget(event ?? {}).scope,
      targetId: values.targetId || qqTarget(event ?? {}).targetId,
      ...(event?.BotId ? { BotId: event.BotId } : {})
    }
  }
  for (const key of [
    'MessageId',
    'EmojiId',
    'RoleId',
    'StrategyId',
    'interaction_id',
    'InteractionId',
    'UserId',
    'ChannelId'
  ]) {
    if (values[key]) input[key] = values[key]
  }
  if (values.channelId) params.channelId = values.channelId
  if (values.interactionId) {
    params.interactionId = values.interactionId
    input.InteractionId = values.interactionId
  }
  if (values.memberOpenId) params.memberOpenId = values.memberOpenId
  if (values.userId) params.userId = values.userId
  if (values.file_path) params.file_path = values.file_path
  if (values.filePath) params.filePath = values.filePath
  if (values.file_data) params.file_data = values.file_data
  if (values.data) params.data = values.data
  if (values.groupActionOp)
    params.groupAction = {
      op: values.groupActionOp,
      group_openids: params.groupActionOpenIds,
      group_ids: params.groupActionIds
    }
  delete params.groupActionOp
  delete params.groupActionOpenIds
  delete params.groupActionIds
  if (action.id === 'interaction.response')
    input.code = Number(values.code || 0)
  if (values.url) params.url = values.url
  if (Object.keys(params).length) input.params = params
  return input
}
