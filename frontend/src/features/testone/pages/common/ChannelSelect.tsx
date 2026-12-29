import { Channel } from '@testone/typing'

const ChannelSelect = ({
  value,
  channels,
  onSelect
}: {
  value: string
  channels: Channel[]
  onSelect: (channel: Channel) => void
}) => {
  return (
    <div className="flex flex-row items-center">
      <select
        aria-label="当前频道"
        value={value}
        onChange={e => {
          const selectedChannel = channels.find(
            item => item.ChannelId === e.target.value
          )
          if (selectedChannel) {
            onSelect(selectedChannel)
          }
        }}
        className="min-w-0 max-w-full px-2 py-1 rounded-md bg-[var(--input-background)] hover:bg-[var(--activityBar-background)] text-[var(--input-foreground)]"
      >
        {Array.isArray(channels) &&
          channels.map(item => {
            return (
              <option key={item.ChannelId} value={item.ChannelId}>
                {item.ChannelName && item.ChannelName !== item.ChannelId
                  ? `${item.ChannelName} · ${item.ChannelId}`
                  : item.ChannelId}
              </option>
            )
          })}
      </select>
    </div>
  )
}

export default ChannelSelect
