import { updateTestone } from '../index';
import { initChannel } from '@testone/config';
import { Channel } from '@testone/typing';

interface ChannelState {
  channels: Channel[];
  current?: Channel;
}

const initialState: ChannelState = {
  channels: [initChannel],
  current: initChannel
};

export const channelsDefaults = initialState;

/**
 * 设置频道列表
 */
export function setChannels(payload: Channel[]) {
  updateTestone(root => {
    const state = root.channels;
    if (Array.isArray(payload)) {
      if (payload.length) {
        state.channels = payload;
      } else {
        state.channels = [initChannel];
      }
    } else {
      state.channels = [initChannel];
    }
  });
}

/**
 * 设置当前频道
 */
export function setCurrentChannel(payload: Channel | undefined) {
  updateTestone(root => {
    const state = root.channels;
    state.current = payload;
  });
}
