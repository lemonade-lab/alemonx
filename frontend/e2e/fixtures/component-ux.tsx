import { ConfigFieldsEditor } from '../../src/components/PackageConfigFields'
import { QQ9Composer } from '../../src/components/ChatComposer'
import { useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { EnvConfigForm } from '../../src/components/EnvConfigForm'
import { ConfirmDialog } from '../../src/components/ConfirmDialog'
export function ComponentFixture() {
  const [content, onChange] = useState(
    '# comment\nexport BOT_TOKEN=demo\nA=1\nB=2\n'
  )
  const [text, setText] = useState('')
  const [sent, setSent] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <main>
      <ConfigFieldsEditor
        fields={[
          {
            name: 'group',
            type: 'object',
            description: '连接列表',
            required: false,
            config: [
              {
                name: 'ports',
                type: 'array<string>',
                description: '端口',
                required: false,
                rules: [{ pattern: '^[0-9]+$', message: '只允许数字' }]
              }
            ]
          }
        ]}
        values={{ group: { ports: ['123', 'abc'] } }}
        onChange={() => {}}
      />
      <EnvConfigForm
        content={content}
        onChange={onChange}
        onOpenText={() => {}}
      />
      <pre>{content}</pre>
      <button onClick={() => setOpen(true)}>危险操作</button>
      <ConfirmDialog
        open={open}
        destructive
        title="确认删除"
        message="只操作测试数据"
        onCancel={() => setOpen(false)}
        onConfirm={() => {}}
      />
      <QQ9Composer
        currentConversation={{
          id: 'demo',
          label: '群',
          private: false,
          event: {},
          updatedAt: 1
        }}
        currentScope="group"
        isQQ
        state="connected"
        text={text}
        setText={setText}
        contacts={['小李', '小王'].map(label => ({
          id: label,
          label,
          source: 'member',
          lastInteractionAt: 1
        }))}
        attachment={null}
        setAttachment={() => {}}
        attachmentInput={input}
        send={async () => setSent(n => n + 1)}
        openHistory={() => {}}
      />
      <output aria-label="发送次数">{sent}</output>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<ComponentFixture />)
