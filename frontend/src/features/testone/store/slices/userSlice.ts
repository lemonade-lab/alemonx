import { updateTestone } from '../index';
import { initBot, initUser } from '@testone/config';
import { User } from '@testone/typing';

interface UserState {
  users: User[];
  bot?: User;
  current?: User;
}

const initialState: UserState = {
  users: [initUser, initBot],
  bot: initBot,
  current: initUser
};

export const usersDefaults = initialState;

export function setUserInitial(payload: UserState) {
  updateTestone(root => {
    const state = root.users;
    state.bot = payload?.bot || initBot;
    state.current = payload?.current || initUser;
    const curUsers = [state.bot, state.current].filter(Boolean) as User[];
    if (Array.isArray(payload?.users)) {
      const incomingUsers = payload.users;
      const newUsers = [...curUsers, ...incomingUsers];
      state.users = newUsers;
    } else {
      state.users = curUsers;
    }
  });
}

/**
 * 设置用户列表
 */
export function setUsers(payload: User[]) {
  updateTestone(root => {
    const state = root.users;
    const curBot = state.bot || initBot;
    const curUser = state.current || initUser;
    const curUsers = [curBot, curUser].filter(Boolean) as User[];
    if (Array.isArray(payload) && payload.length) {
      const incomingUsers = payload;
      const newUsers = [...curUsers, ...incomingUsers];
      state.users = newUsers;
    } else {
      state.users = curUsers;
    }
  });
}

/**
 * 设置机器人
 */
export function setBot(payload: User | undefined) {
  updateTestone(root => {
    const state = root.users;
    if (payload) {
      state.bot = payload;
    }
  });
}

/**
 * 设置当前用户
 */
export function setCurrentUser(payload: User | undefined) {
  updateTestone(root => {
    const state = root.users;
    if (payload) {
      state.current = payload;
    }
  });
}
