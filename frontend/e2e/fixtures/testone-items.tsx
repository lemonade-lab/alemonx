import MessageWindow from '@testone/component/MessageWindow'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import CommandItem from '@testone/component/CommandItem'
import ChannelItem from '@testone/pages/common/ChannelItem'

export function Items() {
  const [count, setCount] = useState(0)
  const record = () => setCount(n => n + 1)
  return (
    <>
      <CommandItem
        command={{ title: '查询', description: '查看状态', text: 'ping' }}
        onCommandSelect={record}
      />
      <ChannelItem
        channel={{
          ChannelId: '1',
          GuildId: '1',
          ChannelName: '大厅',
          ChannelAvatar: ''
        }}
        selected
        onSelect={record}
      />
      <output aria-label="操作次数">{count}</output>
      <MessageWindow
        message={[
          {
            UserId: 'a',
            UserName: '小王',
            UserAvatar: '',
            CreateAt: 42,
            data: [{ type: 'Text', value: count ? '编辑后的消息' : '示例' }]
          }
        ]}
        UserId="b"
        onDelete={record}
        onInput={record}
        onSend={record}
        onInspect={record}
      />
    </>
  )
}
createRoot(document.getElementById('testone')!).render(<Items />)
