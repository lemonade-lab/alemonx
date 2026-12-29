import { Command } from '@testone/typing';

const CommandItem = ({
  command,
  onCommandSelect
}: {
  command: Command;
  onCommandSelect: (command: Command) => void;
}) => {
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation();
        e.preventDefault();
        onCommandSelect(command);
      }}
      className="command-item flex w-full text-left items-center p-2 rounded hover:bg-[var(--list-hoverBackground)] cursor-pointer animated fadeInUp hover-lift"
    >
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-[var(--foreground)] truncate">
          {command.title}
        </span>
        <span className="block text-xs opacity-75 text-[var(--descriptionForeground)] truncate">
          {command.description}
        </span>
      </span>
    </button>
  );
};

export default CommandItem;
