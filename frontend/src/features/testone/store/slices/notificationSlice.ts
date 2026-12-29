import { updateTestone } from '../index';

export type SystemNotification = {
  id: string;
  type: 'notice' | 'member_change' | 'channel_change' | 'guild_change';
  title: string;
  content: string;
  CreateAt: number;
  duration?: number; // 毫秒，0 表示不自动关闭
};

interface NotificationState {
  notifications: SystemNotification[];
}

const initialState: NotificationState = {
  notifications: []
};

export const notificationDefaults = initialState;

export function addNotification(
  payload: Omit<SystemNotification, 'id' | 'CreateAt'>
) {
  updateTestone(root => {
    const state = root.notification;
    const notification: SystemNotification = {
      ...payload,
      id: Date.now().toString(36) + Math.random().toString(36).substring(2),
      CreateAt: Date.now(),
      duration: payload.duration ?? 5000
    };
    state.notifications.push(notification);
  });
}

export function removeNotification(payload: string) {
  updateTestone(root => {
    const state = root.notification;
    state.notifications = state.notifications.filter(n => n.id !== payload);
  });
}

export function clearNotifications() {
  updateTestone(root => {
    const state = root.notification;
    state.notifications = [];
  });
}
