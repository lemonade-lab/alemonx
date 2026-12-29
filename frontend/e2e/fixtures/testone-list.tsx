import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import VirtualizedList from '@testone/component/VirtualizedList'

const initial = Array.from({ length: 360 }, (_, index) => index + 1)

export function LongList() {
  const [items, setItems] = useState(initial)
  const [following, setFollowing] = useState(false)
  return (
    <>
      <button onClick={() => setFollowing(true)}>回到最新</button>
      <button onClick={() => setItems([...items, items.length + 1])}>
        加入新消息
      </button>
      <div style={{ height: 240 }}>
        <VirtualizedList
          className="relative h-full overflow-auto"
          followEnd={following}
          onNearEndChange={setFollowing}
          items={items}
          itemKey={id => id}
          render={id => (
            <div style={{ height: id % 2 ? 40 : 80 }}>消息 {id}</div>
          )}
        />
      </div>
    </>
  )
}
createRoot(document.getElementById('testone')!).render(<LongList />)
