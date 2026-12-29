import { updateTestone, trimMessages, persistChat } from '../index';
import { MessageItem } from '@testone/typing';

interface ChatState {
  privateMessages: MessageItem[];
  groupMessages: MessageItem[];
  tab: 'group' | 'private' | 'help' | 'config';
  selectMode: boolean; // 是否处于选择删除模式
  selectedKeys: string[]; // 被选中的消息 key
}

const initialState: ChatState = {
  privateMessages: [],
  groupMessages: [],
  // 打开即固定连接本机测试服务：默认直接进入群聊，不再落到连接管理页。
  tab: 'group',
  selectMode: false,
  selectedKeys: []
};

// 与 chatlist CFG.MAX_MESSAGES 对齐
const MAX_MESSAGES = 300;

export const chatDefaults = initialState;

/**
 * 设置当前选项卡
 */
export function setTab(payload: ChatState['tab']) {
  updateTestone(root => {
    const state = root.chat;
    state.tab = payload;
  });
}

/**
 * 设置私聊消息
 */
export function setPrivateMessages(payload: MessageItem[]) {
  updateTestone(root => {
    const state = root.chat;
    state.privateMessages = payload;
  });
}

/**
 * 设置群聊消息
 */
export function setGroupMessages(payload: MessageItem[]) {
  updateTestone(root => {
    const state = root.chat;
    state.groupMessages = payload;
  });
}

/**
 * 追加私聊消息
 */
export function appendPrivateMessage(payload: MessageItem) {
  updateTestone(root => {
    const state = root.chat;
    state.privateMessages.push(payload);
    if (state.privateMessages.length > MAX_MESSAGES) {
      state.privateMessages.splice(
        0,
        state.privateMessages.length - MAX_MESSAGES
      );
    }
  });
  trimMessages('private');
}

/**
 * 追加群聊消息
 */
export function appendGroupMessage(payload: MessageItem) {
  updateTestone(root => {
    const state = root.chat;
    state.groupMessages.push(payload);
    if (state.groupMessages.length > MAX_MESSAGES) {
      state.groupMessages.splice(0, state.groupMessages.length - MAX_MESSAGES);
    }
  });
  trimMessages('group');
}

/**
 * 删除私聊消息
 */
export function deletePrivateMessage(payload: {
  CreateAt: number;
  UserId: string;
}) {
  updateTestone(root => {
    const state = root.chat;
    state.privateMessages = state.privateMessages.filter(
      m => !(m.CreateAt === payload.CreateAt && m.UserId === payload.UserId)
    );
  });

  persistChat();
}

/**
 * 删除群聊消息
 */
export function deleteGroupMessage(payload: {
  CreateAt: number;
  UserId: string;
}) {
  updateTestone(root => {
    const state = root.chat;
    state.groupMessages = state.groupMessages.filter(
      m => !(m.CreateAt === payload.CreateAt && m.UserId === payload.UserId)
    );
  });

  persistChat();
}

/**
 * 清除私聊消息
 */
export function clearPrivateMessages() {
  updateTestone(root => {
    const state = root.chat;
    state.privateMessages = [];
  });

  persistChat();
}

/**
 * 清除群聊消息
 */
export function clearGroupMessages() {
  updateTestone(root => {
    const state = root.chat;
    state.groupMessages = [];
  });

  persistChat();
}

/**
 * 进入或退出选择模式
 */
export function setSelectMode(payload: boolean) {
  updateTestone(root => {
    const state = root.chat;
    state.selectMode = payload;
    if (!payload) {
      state.selectedKeys = [];
    }
  });
}

/**
 * 切换单条消息选择
 */
export function toggleSelectMessage(payload: MessageItem) {
  updateTestone(root => {
    const state = root.chat;
    const key = `${payload.UserId}:${payload.CreateAt}`;
    const exists = state.selectedKeys.includes(key);
    if (exists) {
      state.selectedKeys = state.selectedKeys.filter(k => k !== key);
    } else {
      state.selectedKeys.push(key);
    }
  });
}

/**
 * 批量删除已选择的消息
 */
export function deleteSelectedMessages() {
  updateTestone(root => {
    const state = root.chat;
    if (!state.selectedKeys.length) {
      return;
    }
    const keySet = new Set(state.selectedKeys);
    state.privateMessages = state.privateMessages.filter(
      m => !keySet.has(`${m.UserId}:${m.CreateAt}`)
    );
    state.groupMessages = state.groupMessages.filter(
      m => !keySet.has(`${m.UserId}:${m.CreateAt}`)
    );
    state.selectedKeys = [];
    state.selectMode = false;
  });

  persistChat();
}

/**
 * 添加表情回应
 */
export function addReaction(payload: {
  scope: 'group' | 'private';
  CreateAt: number;
  UserId: string;
  emoji: string;
  reactUserId: string;
}) {
  updateTestone(root => {
    const state = root.chat;
    const { scope, CreateAt, UserId, emoji, reactUserId } = payload;
    const messages =
      scope === 'group' ? state.groupMessages : state.privateMessages;
    const msg = messages.find(
      m => m.CreateAt === CreateAt && m.UserId === UserId
    );
    if (!msg) {
      return;
    }
    if (!msg.reactions) {
      msg.reactions = [];
    }
    const existing = msg.reactions.find(r => r.emoji === emoji);
    if (existing) {
      if (!existing.users.includes(reactUserId)) {
        existing.users.push(reactUserId);
      }
    } else {
      msg.reactions.push({ emoji, users: [reactUserId] });
    }
  });
}

/**
 * 移除表情回应
 */
export function removeReaction(payload: {
  scope: 'group' | 'private';
  CreateAt: number;
  UserId: string;
  emoji: string;
  reactUserId: string;
}) {
  updateTestone(root => {
    const state = root.chat;
    const { scope, CreateAt, UserId, emoji, reactUserId } = payload;
    const messages =
      scope === 'group' ? state.groupMessages : state.privateMessages;
    const msg = messages.find(
      m => m.CreateAt === CreateAt && m.UserId === UserId
    );
    if (!msg || !msg.reactions) {
      return;
    }
    const existing = msg.reactions.find(r => r.emoji === emoji);
    if (existing) {
      existing.users = existing.users.filter(u => u !== reactUserId);
      if (existing.users.length === 0) {
        msg.reactions = msg.reactions.filter(r => r.emoji !== emoji);
      }
    }
  });
}

/**
 * 编辑消息
 */
export function updateMessage(payload: {
  scope: 'group' | 'private';
  CreateAt: number;
  UserId: string;
  data: any;
}) {
  updateTestone(root => {
    const state = root.chat;
    const { scope, CreateAt, UserId, data } = payload;
    const messages =
      scope === 'group' ? state.groupMessages : state.privateMessages;
    const msg = messages.find(
      m => m.CreateAt === CreateAt && m.UserId === UserId
    );
    if (!msg) {
      return;
    }
    msg.data = data;
    msg.UpdateAt = Date.now();
    msg.IsEdited = true;
  });
}
