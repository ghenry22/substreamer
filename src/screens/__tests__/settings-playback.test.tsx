jest.mock('../../store/persistence/kvStorage', () =>
  require('../../store/persistence/__mocks__/kvStorage'),
);

jest.mock('expo-router/react-navigation', () => {
  const React = require('react');
  return { HeaderHeightContext: React.createContext(0) };
});

// The cards have their own suites; here only the screen's reset is under test.
jest.mock('../../components/settings/BackgroundPlaybackCard', () => ({ BackgroundPlaybackCard: () => null }));
jest.mock('../../components/settings/DownloadingCard', () => ({ DownloadingCard: () => null }));
jest.mock('../../components/settings/EqualizerCard', () => ({ EqualizerCard: () => null }));
jest.mock('../../components/settings/LookaheadCacheCard', () => ({ LookaheadCacheCard: () => null }));
jest.mock('../../components/settings/PlaybackModeCard', () => ({ PlaybackModeCard: () => null }));
jest.mock('../../components/settings/PlayerControlsCard', () => ({ PlayerControlsCard: () => null }));
jest.mock('../../components/settings/RemoteControlsCard', () => ({ RemoteControlsCard: () => null }));
jest.mock('../../components/settings/ReplayGainCard', () => ({ ReplayGainCard: () => null }));
jest.mock('../../components/settings/ShuffleAllLimitCard', () => ({ ShuffleAllLimitCard: () => null }));
jest.mock('../../components/settings/SkipIntervalsCard', () => ({ SkipIntervalsCard: () => null }));
jest.mock('../../components/settings/StreamingCard', () => ({ StreamingCard: () => null }));
jest.mock('../../components/StreamFormatSheet', () => ({ StreamFormatSheet: () => null }));
jest.mock('../../components/BottomChrome', () => ({ BottomChrome: () => null }));
jest.mock('../../components/GradientBackground', () => ({
  GradientBackground: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../hooks/useThemedAlert', () => ({
  useThemedAlert: () => ({ confirm: ({ onConfirm }: { onConfirm: () => void }) => onConfirm() }),
}));

const mockApply = {
  applyLookaheadCacheConfig: jest.fn(async () => {}),
  applyPlaybackMode: jest.fn(async () => {}),
  applyReplayGain: jest.fn(async () => {}),
  updateRemoteCapabilities: jest.fn(),
};
jest.mock('../../services/playerService', () => ({
  applyLookaheadCacheConfig: () => mockApply.applyLookaheadCacheConfig(),
  applyPlaybackMode: () => mockApply.applyPlaybackMode(),
  applyReplayGain: () => mockApply.applyReplayGain(),
  updateRemoteCapabilities: () => mockApply.updateRemoteCapabilities(),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { playbackSettingsStore } from '../../store/playbackSettingsStore';
import { SettingsPlaybackScreen } from '../settings-playback';

/** The values the screen's reset writes. */
const RESET = {
  maxBitRate: null,
  streamFormat: 'raw',
  estimateContentLength: false,
  downloadMaxBitRate: 320,
  downloadFormat: 'mp3',
  showSkipIntervalButtons: false,
  showSleepTimerButton: false,
  skipBackwardInterval: 15,
  skipForwardInterval: 30,
  remoteControlMode: 'skip-track',
  lookaheadEnabled: true,
  lookaheadCount: 3,
  playbackMode: 'gapless',
  crossfadeDurationMs: 5000,
  replayGainMode: 'off',
  shuffleAllLimit: 500,
} as const;

beforeEach(() => {
  jest.clearAllMocks();
  playbackSettingsStore.setState(RESET);
});

describe('SettingsPlaybackScreen reset', () => {
  it('hides the reset button while everything is at its reset value', () => {
    render(<SettingsPlaybackScreen />);
    expect(screen.queryByText('Reset to Defaults')).toBeNull();
  });

  it('offers a reset after the shuffle-all limit changes, and the reset restores it', () => {
    playbackSettingsStore.setState({ shuffleAllLimit: null });
    render(<SettingsPlaybackScreen />);

    fireEvent.press(screen.getByText('Reset to Defaults'));

    expect(playbackSettingsStore.getState()).toMatchObject(RESET);
    expect(mockApply.updateRemoteCapabilities).toHaveBeenCalledTimes(1);
    expect(mockApply.applyLookaheadCacheConfig).toHaveBeenCalledTimes(1);
    expect(mockApply.applyPlaybackMode).toHaveBeenCalledTimes(1);
    expect(mockApply.applyReplayGain).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Reset to Defaults')).toBeNull();
  });
});
