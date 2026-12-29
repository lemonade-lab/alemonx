import { updateTestone, connectSocket, cancelSocket } from '../index';
import { preferenceStorage } from '../../../../lib/desktopPreferences';
import { Connect } from '@testone/typing';

interface SocketState {
  connected: boolean;
  isConnecting: boolean;
  allowRestart: boolean;
  lastConfig?: Connect;
  reconnectDelay: number;
  isRestarting: boolean;
  error?: string;
  reconnectAttempts: number;
  autoConnectEnabled: boolean;
  // 用户手动选择的连接，开启后应无限次重连直到显式取消
  persistentReconnect: boolean;
}

// 尝试从 localStorage 读取自动连接开关，默认 true
let _persistedAuto = true;
try {
  const v = preferenceStorage.getItem('autoConnectEnabled');
  if (v !== null) {
    _persistedAuto = v === 'true';
  }
} catch {}

const initialState: SocketState = {
  connected: false,
  isConnecting: false,
  allowRestart: true,
  reconnectDelay: 1200, // 重连基础间隔改为 1.2s
  isRestarting: false,
  reconnectAttempts: 0,
  autoConnectEnabled: _persistedAuto,
  persistentReconnect: false
};

export const socketDefaults = initialState;

/**
 * 请求连接
 */
export function wsConnectRequest(payload: Connect) {
  updateTestone(root => {
    const state = root.socket;
    state.isConnecting = true;
    state.lastConfig = payload;
    state.error = undefined;
  });
  connectSocket(payload);
}

/**
 * 连接成功
 */
export function wsConnected() {
  updateTestone(root => {
    const state = root.socket;
    state.connected = true;
    state.isConnecting = false;
    state.isRestarting = false;
  });
}

/**
 * 连接断开
 */
export function wsDisconnected() {
  updateTestone(root => {
    const state = root.socket;
    state.connected = false;
    state.isConnecting = false;
    state.isRestarting = false; // 断开时清理重启状态，避免无限 loading
  });
}

/**
 * 设置错误
 */
export function wsSetError(payload: string | undefined) {
  updateTestone(root => {
    const state = root.socket;
    state.error = payload;
  });
}

/**
 * 设置是否允许重启
 */
export function wsSetAllowRestart(payload: boolean) {
  updateTestone(root => {
    const state = root.socket;
    state.allowRestart = payload;
  });
}

/**
 * 计划重启
 */
export function wsScheduleRestart() {
  updateTestone(root => {
    const state = root.socket;
    state.isRestarting = true;
  });
}

/**
 * 增加重连次数
 */
export function wsIncReconnect() {
  updateTestone(root => {
    const state = root.socket;
    state.reconnectAttempts += 1;
  });
}

/**
 * 连接稳定（保持一段时间）后清零重连计数。仅由中间件在连接稳定后调用，
 * 避免“握手成功又立刻断开”的循环把计数反复清零导致无限重连。
 */
export function wsResetReconnect() {
  updateTestone(root => {
    const state = root.socket;
    state.reconnectAttempts = 0;
  });
}

/**
 * 取消连接
 */
export function wsCancel() {
  updateTestone(root => {
    const state = root.socket;
    state.isConnecting = false;
    state.isRestarting = false; // 取消时同时清除重启 loading 状态
    state.allowRestart = false;
    state.persistentReconnect = false; // 取消时关闭持久重连
  });
  cancelSocket();
}

/**
 * 设置是否自动连接
 */
export function setAutoConnectEnabled(payload: boolean) {
  updateTestone(root => {
    const state = root.socket;
    state.autoConnectEnabled = payload;
    try {
      preferenceStorage.setItem(
        'autoConnectEnabled',
        payload ? 'true' : 'false'
      );
    } catch {}
  });
}

/**
 * 设置是否持久重连（仅用户手动发起的连接）
 */
export function wsSetPersistent(payload: boolean) {
  updateTestone(root => {
    const state = root.socket;
    state.persistentReconnect = payload;
  });
}
