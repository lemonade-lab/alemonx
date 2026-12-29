import { type QQActionDefinition, type QQScope } from './qqActionCatalog'
import {
  type QQChatPreferences,
  type QQContact,
  type QQFavorite,
  type QQSpace
} from './qqChatStorage'
import { recordText } from './qqChatDirectory'
import { COMPACT_COMPONENT_QUERY } from '../hooks/viewportBreakpoints'
import {
  parseQQInlineSegments,
  parseQQArkCard,
  qqFaceLabel,
  resolveQQAttachmentReferences,
  resolveQQFaceAttachments,
  type QQArkCard,
  type QQMessageSegment as Segment
} from './qqMessageMedia'

export const isCompactLiveChat = () =>
  window.matchMedia(COMPACT_COMPONENT_QUERY).matches
export type LiveEvent = {
  name?: string
  Platform?: string
  BotId?: string
  UserId?: string
  OpenId?: string
  SpaceId?: string
  UserName?: string
  UserAvatar?: string
  ChannelId?: string
  GuildId?: string
  ChannelName?: string
  ChannelAvatar?: string
  MessageId?: string
  MessageText?: string
  CreateAt?: number
  value?: Segment[] | Record<string, unknown>
  _tag?: string
  senderType?: 'bot' | 'user'
  delivery?: 'sending' | 'sent' | 'failed'
  serverMessageID?: string
  context?: LiveEvent
}

export type Conversation = {
  id: string
  label: string
  avatar?: string
  private: boolean
  event: LiveEvent
  lastEvent?: LiveEvent
  updatedAt: number
  synthetic?: boolean
}
export type SystemNotification = {
  id: string
  title: string
  message: string
  createdAt: number
}
export type ActionState =
  'success' | 'warning' | 'failed' | 'timeout' | 'cancelled'
export type MessageDecoration = { pinned?: boolean; reactions?: string[] }
export type ToolRecord = {
  id: string
  action: string
  target: string
  at: number
  state: ActionState
  summary: string
}
export type ProfileState = {
  status: 'idle' | 'loading' | 'ready' | 'unavailable' | 'failed'
  data?: unknown
  message?: string
  updatedAt?: number
}
export type UserProfileState = ProfileState & {
  label?: string
  userID?: string
}
const imageSourceKeys = new Set([
  'fileUrl',
  'FileUrl',
  'file_url',
  'downloadUrl',
  'download_url',
  'qbot_image_host_url',
  'url',
  'Url',
  'URL',
  'src',
  'path',
  'filePath',
  'file_path',
  'sourcePath',
  'source_url',
  'original_url',
  'originImageUrl',
  'origin_image_url',
  'originalUrl',
  'thumbUrl',
  'thumbnailUrl',
  'image_url',
  'imageUrl',
  'preview',
  'source_logo',
  'sourceLogo',
  'pic_url',
  'picUrl'
])
const mediaContainerKeys = [
  'value',
  'data',
  'payload',
  'content',
  'msg',
  'msg_data',
  'attachments',
  'attachment',
  'media',
  'medias',
  'images',
  'image',
  'pics',
  'pic',
  'files',
  'elements',
  'msg_elements',
  'message_elements',
  'qbot_image_hosted_images',
  'ark_data',
  'fields',
  'raw',
  'd',
  'message',
  'Message'
]
const multimediaDownloadBase = 'https://multimedia.nt.qq.com.cn/'

function recordValue(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function shortJSON(value: unknown) {
  try {
    const text = JSON.stringify(value)
    return text.length > 160 ? `${text.slice(0, 157)}...` : text
  } catch {
    return String(value)
  }
}

export function normalizeImageSource(value: unknown, mime = 'image/png') {
  if (typeof value !== 'string') return ''
  const source = value.trim()
  if (!source) return ''
  if (/^base64:\/\//i.test(source)) return base64ImageSource(source, mime)
  if (/^(?:https?:\/\/|data:image\/|blob:)/i.test(source)) return source
  if (/^\/\//.test(source)) return `https:${source}`
  if (/^\/?download\?/i.test(source))
    return new URL(source.replace(/^\//, ''), multimediaDownloadBase).toString()
  if (/^\/(?!\/)/.test(source)) return source
  return ''
}

function safeExternalURL(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.toString()
      : ''
  } catch {
    return ''
  }
}

function isRenderableImageSource(value: unknown) {
  return Boolean(normalizeImageSource(value))
}

function base64ImageSource(value: string, mime = 'image/png') {
  const raw = value.replace(/^base64:\/\//i, '')
  return `data:${mime};base64,${raw}`
}

function binaryImageSource(value: unknown, mime = 'image/png') {
  if (!Array.isArray(value)) return ''
  const bytes = value.filter(item => Number.isInteger(item)) as number[]
  if (!bytes.length || bytes.length !== value.length) return ''
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1)
    binary += String.fromCharCode(bytes[index] & 255)
  return `data:${mime};base64,${btoa(binary)}`
}

export function imageSourceFromValue(
  value: unknown,
  options?: Record<string, unknown>
) {
  const mime =
    recordText(options || {}, [
      'mime',
      'mimeType',
      'MimeType',
      'content_type'
    ]) || 'image/png'
  if (typeof value === 'string') {
    const source = normalizeImageSource(value, mime)
    if (!source) return ''
    return source
  }
  const binary = binaryImageSource(value, mime)
  if (binary) return binary
  const record = recordValue(value)
  if (!record) return ''
  for (const key of imageSourceKeys) {
    const source = recordText(record, [key])
    if (isRenderableImageSource(source))
      return normalizeImageSource(source, mime)
  }
  const hosted = record.qbot_image_host
  if (hosted && typeof hosted === 'object' && !Array.isArray(hosted)) {
    const source = recordText(hosted as Record<string, unknown>, ['url'])
    if (isRenderableImageSource(source))
      return normalizeImageSource(source, mime)
  }
  return ''
}

export function fileDisplayName(segment: Segment) {
  const value = segment.value
  const record = recordValue(value)
  const raw =
    recordText(
      {
        ...(record || {}),
        ...(segment.options || {}),
        ...(segment as unknown as Record<string, unknown>)
      },
      [
        'name',
        'filename',
        'fileName',
        'FileName',
        'file_name',
        'alt',
        'url',
        'Url',
        'path',
        'src'
      ]
    ) || (typeof value === 'string' ? value : '')
  const text = raw || (/Image/i.test(segment.type) ? '图片' : segment.type)
  return text.split(/[\\/]/).pop() || text
}

function cardPlainText(card: QQArkCard) {
  const heading = card.tag ? `[${card.tag}] ${card.title}` : card.title
  return [heading, card.description, safeExternalURL(card.jumpURL)]
    .filter(Boolean)
    .join('\n')
}

export function segmentPlainText(segment: Segment) {
  if (segment.type === 'Text') return String(segment.value ?? '')
  if (segment.type === 'Mention') return `@${String(segment.value ?? '成员')}`
  if (segment.type === 'Face') return qqFaceLabel(segment.value)
  const record = recordValue(segment.value)
  if (segment.type === 'ArkCard')
    return cardPlainText(segment.value as QQArkCard)
  if (segment.type === 'Markdown')
    return recordText(record || {}, ['content', 'markdown']) || '[Markdown]'
  if (segment.type === 'Keyboard') return '[按钮]'
  if (segment.type === 'QQFaceImage')
    return recordText(segment.options || {}, ['alt']) || '[QQ表情]'
  if (/Image/i.test(segment.type)) {
    const name = fileDisplayName(segment)
    return name && name !== '图片' ? `[图片 ${name}]` : '[图片]'
  }
  if (/Video/i.test(segment.type)) return `[视频 ${fileDisplayName(segment)}]`
  if (/Audio|Voice/i.test(segment.type))
    return `[语音 ${fileDisplayName(segment)}]`
  if (/File|Media/i.test(segment.type))
    return `[文件 ${fileDisplayName(segment)}]`
  if (typeof segment.value === 'string' || typeof segment.value === 'number')
    return String(segment.value)
  return segment.value === undefined
    ? `[${segment.type}]`
    : shortJSON(segment.value)
}

export function eventText(event: LiveEvent) {
  return messageSegments(event).map(segmentPlainText).join('')
}

export function imageSegmentsFromEvent(event: LiveEvent) {
  const root = event as unknown as Record<string, unknown>
  const segments: Segment[] = []
  const seenObjects = new Set<object>()
  const seenSources = new Set<string>()
  const addSource = (source: string, label?: string) => {
    const normalized = source.trim()
    if (!normalized || seenSources.has(normalized)) return
    seenSources.add(normalized)
    segments.push({
      type: 'ImageURL',
      value: normalized,
      options: { alt: label || '图片' }
    })
  }
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (seenObjects.has(node)) return
    seenObjects.add(node)
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    const record = node as Record<string, unknown>
    const direct = imageSourceFromValue(record)
    if (direct)
      addSource(
        direct,
        recordText(record, ['filename', 'fileName', 'file_name', 'name', 'alt'])
      )
    for (const [key, value] of Object.entries(record)) {
      if (imageSourceKeys.has(key) && isRenderableImageSource(value))
        addSource(
          normalizeImageSource(value),
          recordText(record, [
            'filename',
            'fileName',
            'file_name',
            'name',
            'alt'
          ])
        )
      if (mediaContainerKeys.includes(key)) {
        if (isRenderableImageSource(value))
          addSource(
            normalizeImageSource(value),
            recordText(record, [
              'filename',
              'fileName',
              'file_name',
              'name',
              'alt'
            ])
          )
        visit(value)
      }
    }
  }
  visit(root)
  for (const key of mediaContainerKeys) visit(root[key])
  return segments
}

function nestedRecordValue(
  root: Record<string, unknown>,
  path: string[]
): unknown {
  let current: unknown = root
  for (const key of path) {
    const record = recordValue(current)
    if (!record) return undefined
    current = record[key]
  }
  return current
}

function indexedImageSegmentsFromEvent(event: LiveEvent) {
  const root = event as unknown as Record<string, unknown>
  const paths = [
    ['value', 'attachments'],
    ['attachments'],
    ['raw_message', 'attachments'],
    ['raw_message', 'd', 'attachments'],
    ['raw', 'attachments'],
    ['raw', 'd', 'attachments'],
    ['d', 'attachments'],
    ['MessageMedia'],
    ['value', 'qbot_image_hosted_images'],
    ['qbot_image_hosted_images'],
    ['raw_message', 'qbot_image_hosted_images'],
    ['raw_message', 'd', 'qbot_image_hosted_images'],
    ['raw', 'qbot_image_hosted_images'],
    ['raw', 'd', 'qbot_image_hosted_images'],
    ['d', 'qbot_image_hosted_images']
  ]
  for (const path of paths) {
    const items = nestedRecordValue(root, path)
    if (!Array.isArray(items) || !items.length) continue
    const indexed = items.map(item => {
      const source = imageSourceFromValue(item)
      if (!source) return undefined
      const record = recordValue(item) || {}
      return {
        type: 'ImageURL',
        value: source,
        options: {
          alt:
            recordText(record, [
              'filename',
              'fileName',
              'FileName',
              'file_name',
              'name',
              'alt'
            ]) || '图片',
          mime:
            recordText(record, [
              'mime',
              'mimeType',
              'MimeType',
              'content_type'
            ]) || 'image/png'
        }
      } satisfies Segment
    })
    if (indexed.some(Boolean)) return indexed
  }
  return imageSegmentsFromEvent(event)
}

export function messageSegments(event: LiveEvent) {
  const card = parseQQArkCard(event)
  const rawText = recordText(event as unknown as Record<string, unknown>, [
    'MessageText',
    'display_content',
    'displayContent',
    'content',
    'message'
  ])
  const sourceSegments = Array.isArray(event.value)
    ? event.value.flatMap(segment =>
        segment.type === 'Text'
          ? parseQQInlineSegments(String(segment.value ?? ''))
          : [segment]
      )
    : []
  const hasTextSegment = sourceSegments.some(
    segment => segment.type === 'Text' || segment.type === 'Face'
  )
  const textSegments = card
    ? []
    : rawText && !hasTextSegment
      ? parseQQInlineSegments(rawText)
      : Array.isArray(event.value)
        ? []
        : parseQQInlineSegments(rawText)
  const unresolvedSegments = [...textSegments, ...sourceSegments].filter(
    segment =>
      segment.type !== 'ArkCard' &&
      (!card || segment.type !== 'Text') &&
      (segment.type !== 'Text' || String(segment.value ?? ''))
  )
  const indexedImages = indexedImageSegmentsFromEvent(event)
  const attachmentResolution = resolveQQAttachmentReferences(
    unresolvedSegments,
    indexedImages
  )
  const { segments } = resolveQQFaceAttachments(
    attachmentResolution.segments,
    indexedImages,
    attachmentResolution.usedIndexes
  )
  const cardImageSources = new Set(
    card
      ? [card.imageURL, card.sourceLogoURL]
          .map(source => normalizeImageSource(source))
          .filter(Boolean)
      : []
  )
  const images = imageSegmentsFromEvent(event).filter(image => {
    const source = imageSourceFromValue(image.value, image.options)
    return (
      !cardImageSources.has(source) &&
      !segments.some(
        segment =>
          imageSourceFromValue(segment.value, segment.options) === source
      )
    )
  })
  return [
    ...(card ? [{ type: 'ArkCard', value: card } satisfies Segment] : []),
    ...segments,
    ...images
  ]
}

export function hasSelectedTextIn(node: HTMLElement | null) {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || !selection.toString()) return false
  if (!node) return true
  const anchor = selection.anchorNode
  const focus = selection.focusNode
  return Boolean(
    (anchor && node.contains(anchor)) || (focus && node.contains(focus))
  )
}

export function qqTarget(event: LiveEvent) {
  const space = event.SpaceId || ''
  const open = event.OpenId || ''
  const bot = event.BotId ? { BotId: event.BotId } : {}
  if (space.startsWith('GROUP:'))
    return { scope: 'group' as const, targetId: space.slice(6), ...bot }
  if (space.startsWith('GUILD:'))
    return { scope: 'channel' as const, targetId: space.slice(6), ...bot }
  if (open.startsWith('C2C:'))
    return { scope: 'c2c' as const, targetId: open.slice(4), ...bot }
  if (open.startsWith('DIRECT:'))
    return { scope: 'direct' as const, targetId: open.slice(7), ...bot }
  if (event.name === 'private.message.create')
    return { scope: 'c2c' as const, targetId: event.UserId || '', ...bot }
  return {
    scope: 'channel' as const,
    targetId: event.ChannelId || event.GuildId || '',
    ...bot
  }
}

export function conversationTarget(event: LiveEvent) {
  const target = qqTarget(event)
  return `${target.scope}:${target.targetId}`
}

export function conversationID(event: LiveEvent) {
  const target = conversationTarget(event)
  return `${target.startsWith('c2c:') || target.startsWith('direct:') ? 'user' : 'channel'}:${target}`
}

export function isBotMessage(event: LiveEvent) {
  return event.senderType === 'bot' || event.UserName === '机器人'
}

export function eventUserID(event: LiveEvent) {
  return event.UserId || event.OpenId?.replace(/^(?:C2C|DIRECT):/, '') || ''
}

export function contactFromEvent(event: LiveEvent): QQContact | undefined {
  const userID = eventUserID(event)
  if (!userID || isBotMessage(event)) return undefined
  return {
    id: `user:${userID}`,
    label: event.UserName || userID,
    avatar: event.UserAvatar,
    source:
      event.name === 'private.message.create' ? 'private' : 'conversation',
    lastInteractionAt: event.CreateAt || Date.now()
  }
}

export type QQIdentity = { name: string; avatar?: string }

export function makeSpaceConversation(space: QQSpace): Conversation {
  const targetID = space.id
    .replace(/^channel:(?:group|channel|direct):/, '')
    .replace(/^channel:/, '')
  const event: LiveEvent =
    space.scope === 'group'
      ? {
          name: 'message.create',
          Platform: 'qq-bot',
          ChannelId: targetID,
          GuildId: targetID,
          SpaceId: `GROUP:${targetID}`,
          ChannelName: space.label,
          ChannelAvatar: space.avatar
        }
      : {
          name: 'message.create',
          Platform: 'qq-bot',
          ChannelId: targetID,
          GuildId: targetID,
          SpaceId: `GUILD:${targetID}`,
          ChannelName: space.label,
          ChannelAvatar: space.avatar
        }
  return {
    id: conversationID(event),
    label: space.label,
    avatar: space.avatar,
    private: false,
    event,
    updatedAt: space.updatedAt,
    synthetic: true
  }
}

export function scopeName(scope: QQScope | '') {
  return (
    (
      {
        group: '群',
        channel: '频道',
        c2c: '私聊',
        direct: '频道私信',
        global: '全局'
      } as Record<string, string>
    )[scope] || '未选择会话'
  )
}

export {writeClipboardText} from '../lib/writeClipboardText'

export type QQ9ShellProps = {
  activeNav:
    | 'messages'
    | 'notifications'
    | 'contacts'
    | 'spaces'
    | 'favorites'
    | 'profile'
    | 'tools'
    | 'audit'
    | 'settings'
  setActiveNav: (
    value:
      | 'messages'
      | 'notifications'
      | 'contacts'
      | 'spaces'
      | 'favorites'
      | 'profile'
      | 'tools'
      | 'audit'
      | 'settings'
  ) => void
  rightOpen: boolean
  setRightOpen: (value: boolean) => void
  search: string
  setSearch: (value: string) => void
  state: 'connecting' | 'connected' | 'failed'
  reconnect: () => void
  conversations: Conversation[]
  systemNotifications: SystemNotification[]
  clearSystemNotifications: () => void
  unreadConversationIDs: Record<string, true>
  selected: string
  selectConversation: (id: string) => void
  currentConversation?: Conversation
  currentEvent?: LiveEvent
  currentScope: QQScope | ''
  messages: LiveEvent[]
  isQQ: boolean
  text: string
  setText: (value: string) => void
  attachment: File | null
  setAttachment: (value: File | null) => void
  attachmentInput: React.RefObject<HTMLInputElement | null>
  send: () => Promise<void>
  deleteMessage: (event: LiveEvent) => void
  decorateMessage: (
    event: LiveEvent,
    action:
      'message.pin' | 'message.unpin' | 'reaction.add' | 'reaction.remove',
    emoji?: string
  ) => void
  decorations: Record<string, MessageDecoration>
  toggleFavorite: (event: LiveEvent) => void
  favorites: QQFavorite[]
  contacts: QQContact[]
  spaces: QQSpace[]
  preferences: QQChatPreferences
  setPreferences: React.Dispatch<React.SetStateAction<QQChatPreferences>>
  profile: ProfileState
  refreshProfile: () => void
  members: ProfileState
  refreshMembers: () => void
  botProfile: UserProfileState
  botIdentity: QQIdentity
  userProfile: UserProfileState
  refreshUserProfile: (event: LiveEvent) => void
  manageMember: (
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
  ) => void
  manageChannel: (
    channelID: string,
    actionID:
      | 'channel.create'
      | 'channel.update'
      | 'channel.delete'
      | 'channel.announce'
  ) => void
  roles: ProfileState
  refreshRoles: () => void
  manageRole: (
    roleID: string,
    actionID: 'role.create' | 'role.update' | 'role.delete'
  ) => void
  groupBotState: ProfileState
  groupMuteSetting: ProfileState
  joinRequests: ProfileState
  manageJoinRequest: (item: Record<string, unknown>, approve: boolean) => void
  groups: string[]
  showUnavailable: boolean
  setShowUnavailable: (value: boolean) => void
  activeDefinition?: QQActionDefinition
  activeAction: string
  chooseAction: (action: QQActionDefinition) => void
  currentScopeForActions: QQScope | ''
  formValues: Record<string, unknown>
  setFormValues: React.Dispatch<React.SetStateAction<Record<string, unknown>>>
  busy: boolean
  executeTool: () => Promise<void>
  tools: ToolRecord[]
  clearAudit: () => void
  clearHistory: () => void
  resetLayout: () => void
  recordMessages: number
  recordBytes: number
  onClearServerHistory: () => void
  serverClearing: boolean
  runDirectoryRead: (action: 'me.guilds' | 'guild.list') => void
  openContactConversation: (contact: QQContact) => void
  openSpaceConversation: (space: QQSpace) => void
}

export function formatTime(value?: number) {
  return value
    ? new Date(value).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    : ''
}
