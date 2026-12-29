import { formatPayload } from '@testone/core/formatPayload'
import { Tabs } from '../../../components/Tabs'
import { useId, useState } from 'react'
import type { MessageItem } from '@testone/typing'
import dayjs from 'dayjs'
import { Modal } from '../../../components/Modal'

interface PayloadInspectorProps {
  item: MessageItem | null
  open: boolean
  onClose: () => void
}

export default function PayloadInspector({
  item,
  open,
  onClose
}: PayloadInspectorProps) {
  const prefix = useId()
  const [copyStatus, setCopyStatus] = useState('')
  const [tab, setTab] = useState<'formatted' | 'raw'>('formatted')

  const rawJson = item ? formatPayload(item) : ''

  const dataJson = item?.data ? formatPayload(item.data) : ''

  const onCopy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => setCopyStatus('已复制'),
      () => setCopyStatus('请手动复制')
    )
    if (!navigator.clipboard) setCopyStatus('请手动复制')
  }

  if (!open || !item) return null

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel="消息结构查看器"
      className="testone-modal-surface bg-black/40"
    >
      <div className="modal-surface modal-surface-flush flex w-[min(520px,calc(100vw-32px))] max-h-[calc(100dvh-32px)] flex-col">
        {/* 头部 */}
        <header className="flex items-center justify-between px-4 py-2 border-b border-[var(--panel-border)]">
          <span className="text-sm font-semibold">消息结构查看器</span>
          <button
            className="text-xs px-2 py-0.5 rounded hover:opacity-80"
            aria-label="关闭消息结构查看器"
            onClick={() => {
              setCopyStatus('')
              onClose()
            }}
          >
            ✕
          </button>
        </header>

        {/* 消息元信息 */}
        <div className="px-4 py-2 text-xs border-b border-[var(--panel-border)] space-y-1">
          <div className="flex gap-4">
            <span>
              用户: <b>{item.UserName}</b> ({item.UserId})
            </span>
            <span>
              时间: {dayjs(item.CreateAt).format('YYYY-MM-DD HH:mm:ss')}
            </span>
          </div>
          {item.MessageId && (
            <div>
              MessageId: <span className="font-mono">{item.MessageId}</span>
            </div>
          )}
          {item.IsEdited && (
            <div className="text-(--theme-warning-text)">
              已编辑{' '}
              {item.UpdateAt ? dayjs(item.UpdateAt).format('HH:mm:ss') : ''}
            </div>
          )}
          <div>
            数据段数: <b>{item.data?.length || 0}</b> | 类型:{' '}
            {item.data?.map(d => d.type).join(', ') || '无'}
          </div>
          {item.reactions && item.reactions.length > 0 && (
            <div>
              表情:{' '}
              {item.reactions
                .map(r => `${r.emoji}(${r.users.length})`)
                .join(' ')}
            </div>
          )}
        </div>

        {/* Tab 切换 */}
        <div className="flex border-b border-[var(--panel-border)]">
          <Tabs<'formatted' | 'raw'>
            ariaLabel="消息数据格式"
            idPrefix={prefix}
            value={tab}
            items={[
              { id: 'formatted', label: 'DataEnums[]' },
              { id: 'raw', label: '完整消息体' }
            ]}
            onChange={value => {
              setTab(value)
              setCopyStatus('')
            }}
          />
          <span role="status" className="self-center text-xs">
            {copyStatus}
          </span>
          <button
            className="ml-auto text-xs px-2 py-0.5 mr-2 rounded bg-[var(--button-background)] text-[var(--button-foreground)] hover:opacity-80"
            onClick={() => onCopy(tab === 'formatted' ? dataJson : rawJson)}
          >
            复制
          </button>
        </div>

        {/* 内容 */}
        <div
          role="tabpanel"
          tabIndex={0}
          id={`${prefix}-panel-${tab}`}
          aria-labelledby={`${prefix}-tab-${tab}`}
          className="flex-1 overflow-auto scrollbar p-2"
        >
          {tab === 'formatted' ? (
            <div className="space-y-1">
              {item.data?.map((segment, i) => (
                <div
                  key={i}
                  className="rounded border border-[var(--panel-border)] p-2"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-(--theme-info-soft) text-(--theme-info-text)">
                      {segment.type}
                    </span>
                    <span className="text-xs text-[var(--descriptionForeground)]">
                      [{i}]
                    </span>
                  </div>
                  <pre className="text-xs leading-relaxed whitespace-pre-wrap break-all select-text max-h-32 overflow-auto scrollbar">
                    {typeof segment.value === 'string'
                      ? segment.value.length > 200
                        ? segment.value.slice(0, 200) + '...(truncated)'
                        : segment.value
                      : JSON.stringify(segment.value, null, 2)}
                  </pre>
                </div>
              )) || (
                <div className="text-xs text-[var(--descriptionForeground)]">
                  无数据
                </div>
              )}
            </div>
          ) : (
            <pre className="text-xs leading-relaxed whitespace-pre-wrap break-all select-text">
              {rawJson}
            </pre>
          )}
        </div>
      </div>
    </Modal>
  )
}
