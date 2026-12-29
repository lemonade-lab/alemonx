import type { Command } from '@testone/typing';

export function filterCommands(commands: Command[], search: string) {
  if (!search.trim()) return commands;
  const query = search.toLowerCase();
  return commands.filter(
    command =>
      command.title.toLowerCase().includes(query) ||
      command.description.toLowerCase().includes(query) ||
      command.text.toLowerCase().includes(query)
  );
}
