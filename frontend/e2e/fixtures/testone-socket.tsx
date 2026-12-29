import { createRoot } from 'react-dom/client'
import { useAppSelector } from '@testone/store'
import { wsCancel, wsConnectRequest } from '@testone/store/slices/socketSlice'

export function SocketProbe() {
  const connected = useAppSelector(s => s.socket.connected)
  const commands = useAppSelector(s => s.commands.commands)
  return (
    <>
      <button
        onClick={() =>
          wsConnectRequest({ host: '127.0.0.1', port: 4173, name: '测试' })
        }
      >
        连接
      </button>
      <button onClick={wsCancel}>断开</button>
      <output>{connected ? '已连接' : '已断开'}</output>
      {commands.map(command => (
        <div key={command.title}>{command.title}</div>
      ))}
    </>
  )
}
createRoot(document.getElementById('testone')!).render(<SocketProbe />)
