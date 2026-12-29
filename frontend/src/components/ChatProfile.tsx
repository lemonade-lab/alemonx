import { useState } from 'react'
import { Loader2 } from './icons'
import { type QQContact } from './qqChatStorage'
import { recordText, resultItems } from './qqChatDirectory'
import { type LiveEvent, type ProfileState } from './chatMessageUtils'

export function QQ9Profile({
  event,
  members,
  openContact,
  mentionContact
}: {
  event?: LiveEvent
  members: ProfileState
  openContact: (contact: QQContact) => void
  mentionContact: (contact: QQContact) => void
}) {
  if (!event)
    return (
      <div className="min-h-0 px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
        <p>选择会话后可读取群、频道或私聊资料。</p>
      </div>
    )
  return (
    <div className="min-h-0 px-2 py-3">
      <section className=" pt-3">
        <b className="block text-xs">公告</b>
        <p className="mt-1 mb-0 text-[11px] leading-relaxed text-(--theme-text-muted)">
          当前 QQ Bot 未提供可安全读取的群公告内容。
        </p>
      </section>
      <section className="mt-3 pt-3">
        <header className="flex items-center justify-between">
          <div>
            <b className="block text-xs">成员</b>
            <small className="mt-0.5 block text-[10px] text-(--theme-text-muted)">
              {members.message ||
                '打开会话时会自动读取；无成员列表能力时使用已知发言者。'}
            </small>
          </div>
          {members.status === 'loading' ? (
            <Loader2 className="size-4 animate-spin text-(--theme-text-muted)" />
          ) : null}
        </header>
        {members.status === 'ready' ? (
          <MemberRows
            data={members.data}
            openContact={openContact}
            mentionContact={mentionContact}
          />
        ) : members.status === 'failed' || members.status === 'unavailable' ? (
          <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
            {members.message}
          </p>
        ) : null}
      </section>
    </div>
  )
}

function MemberRows({
  data,
  openContact,
  mentionContact
}: {
  data: unknown
  openContact: (contact: QQContact) => void
  mentionContact: (contact: QQContact) => void
}) {
  const rows = resultItems(data)
  return (
    <div className="mt-2 grid gap-1">
      {rows.slice(0, 50).map((item, index) => {
        const name =
          recordText(item, ['nick', 'username', 'name', 'user_name']) ||
          recordText(item, ['user_id', 'id', 'userId']) ||
          '未知成员'
        const userID = recordText(item, [
          'user_id',
          'id',
          'userId',
          'member_openid',
          'openid'
        ])
        const avatar = recordText(item, [
          'avatar',
          'avatar_url',
          'avatarUrl',
          'head_url',
          'headUrl',
          'headurl',
          'user_avatar',
          'userAvatar'
        ])
        const contact: QQContact = {
          id: `user:${userID || name}`,
          label: name,
          avatar,
          source: 'member',
          lastInteractionAt: Date.now()
        }
        return (
          <div
            className="group flex items-center gap-1.5 rounded-md px-1 py-1 text-[11px] hover:bg-(--theme-surface-hover)"
            key={`${name}:${index}`}
          >
            <button
              className="inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-(--theme-surface-active) text-(--theme-text-secondary) [&_img]:size-full [&_img]:object-cover"
              onClick={() => openContact(contact)}
              title={`打开与 ${name} 的私聊`}
              aria-label={`打开与 ${name} 的私聊`}
            >
              {avatar ? <img src={avatar} alt="" /> : name.slice(0, 1)}
            </button>
            <button
              className="min-w-0 flex-1 truncate border-0 bg-transparent p-0 text-left text-inherit"
              onClick={() => mentionContact(contact)}
              title={`提及 ${name}`}
            >
              {name}
            </button>
          </div>
        )
      })}
      {!rows.length && (
        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
          QQ 返回了空成员列表。
        </p>
      )}
    </div>
  )
}

export function CopyableText({
  value,
  className = ''
}: {
  value: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const copy = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <span
      className={`qq9-copyable-value relative block min-w-0 ${className}`}
      tabIndex={0}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false)
      }}
    >
      <span className="block truncate">{value}</span>
      {open && (
        <span className="qq9-copyable-tooltip" role="tooltip">
          <span className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
            {value}
          </span>
          <button type="button" onClick={copy}>
            {copied ? '已复制' : '复制'}
          </button>
        </span>
      )}
    </span>
  )
}

export function ProfileRows({ data }: { data: unknown }) {
  if (!data || typeof data !== 'object')
    return (
      <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-(--theme-text-muted)">
        QQ 返回了空资料。
      </p>
    )
  return (
    <dl className="m-0 grid gap-1">
      {Object.entries(data as Record<string, unknown>)
        .filter(([key]) => !/(token|secret|password)/i.test(key))
        .slice(0, 8)
        .map(([key, value]) => {
          const displayValue =
            typeof value === 'boolean'
              ? value
                ? '是'
                : '否'
              : typeof value === 'string' || typeof value === 'number'
                ? String(value)
                : '已返回结构化数据'
          return (
            <div
              className="grid grid-cols-[82px_minmax(0,1fr)] gap-2 text-[11px]"
              key={key}
            >
              <dt className="text-(--theme-text-muted)">{key}</dt>
              <dd className="m-0 min-w-0">
                <CopyableText value={displayValue} />
              </dd>
            </div>
          )
        })}
    </dl>
  )
}
