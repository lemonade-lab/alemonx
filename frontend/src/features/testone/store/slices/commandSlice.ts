import { updateTestone } from '../index';
import { initCommand } from '@testone/config';
import { Command } from '@testone/typing';

interface CommandState {
  commands: Command[];
}

const initialState: CommandState = {
  commands: [initCommand]
};

export const commandsDefaults = initialState;

/**
 * 设置命令列表
 */
export function setCommands(payload: Command[]) {
  updateTestone(root => {
    const state = root.commands;
    if (Array.isArray(payload)) {
      if (payload.length) {
        state.commands = payload;
      } else {
        state.commands = [initCommand];
      }
    } else {
      state.commands = [initCommand];
    }
  });
}
