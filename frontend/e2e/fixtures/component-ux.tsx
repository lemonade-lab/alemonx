import { ConfigFieldsEditor } from '../../src/components/PackageConfigFields'
import { RobotJourney } from '../../src/features/robot/RobotJourney'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { EnvConfigForm } from '../../src/components/EnvConfigForm'
import { ConfirmDialog } from '../../src/components/ConfirmDialog'
export function ComponentFixture() {
  const [content, onChange] = useState(
    '# comment\nexport BOT_TOKEN=demo\nA=1\nB=2\n'
  )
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
      <RobotJourney
        root="/tmp/ux-robot"
        processLabel="前台"
        onConnect={() => {}}
      />
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<ComponentFixture />)
