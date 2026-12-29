import { Channel } from '@testone/typing';

const ChannelItem = ({
  channel,
  selected,
  onSelect
}: {
  channel: Channel;
  selected: boolean;
  onSelect: (channel: Channel) => void;
}) => {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className="flex w-full text-left aria-pressed:bg-[var(--list-hoverBackground)] items-center p-2 hover:bg-[var(--list-hoverBackground)] cursor-pointer animated fadeInUp hover-lift"
      onClick={() => onSelect(channel)}
    >
      <img
        src={channel.ChannelAvatar}
        alt=""
        className="w-8 h-8 rounded-full mr-2"
      />
      <span className="block text-sm">{channel.ChannelName}</span>
    </button>
  );
};

export default ChannelItem;
