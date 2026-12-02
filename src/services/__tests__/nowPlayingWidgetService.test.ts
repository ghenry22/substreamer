jest.mock('../../store/persistence/kvStorage', () =>
  require('../../store/persistence/__mocks__/kvStorage'),
);

const mockSetState = jest.fn();
const mockSetLabels = jest.fn();
const mockHasWidgets = jest.fn(() => true);
const mockActionListeners: Array<(action: string) => void> = [];
const mockRemoveListener = jest.fn();
jest.mock('expo-now-playing-widget', () => ({
  setWidgetState: (...a: unknown[]) => mockSetState(...a),
  setWidgetLabels: (...a: unknown[]) => mockSetLabels(...a),
  hasWidgets: () => mockHasWidgets(),
  addWidgetActionListener: (listener: (action: string) => void) => {
    mockActionListeners.push(listener);
    return { remove: () => mockRemoveListener() };
  },
}));

const mockResolveCached = jest.fn(async (..._a: unknown[]): Promise<string | null> => null);
const mockEnsureCached = jest.fn(async (..._a: unknown[]) => {});
const mockCacheListeners = new Map<string, () => void>();
jest.mock('../imageCacheService', () => ({
  resolveCachedImageUri: (...a: unknown[]) => mockResolveCached(...a),
  ensureCached: (...a: unknown[]) => mockEnsureCached(...a),
  subscribeImageCacheUpdate: (id: string, listener: () => void) => {
    mockCacheListeners.set(id, listener);
    return () => mockCacheListeners.delete(id);
  },
}));

const mockPlayer = {
  togglePlayPause: jest.fn(async () => {}),
  skipToNext: jest.fn(async () => {}),
  skipToPrevious: jest.fn(async () => {}),
  cycleRepeatMode: jest.fn(async () => {}),
  shuffleQueue: jest.fn(async () => {}),
};
jest.mock('../playerService', () => ({
  togglePlayPause: () => mockPlayer.togglePlayPause(),
  skipToNext: () => mockPlayer.skipToNext(),
  skipToPrevious: () => mockPlayer.skipToPrevious(),
  cycleRepeatMode: () => mockPlayer.cycleRepeatMode(),
  shuffleQueue: () => mockPlayer.shuffleQueue(),
}));

import { Platform } from 'react-native';

import i18n from '../../i18n/i18n';
import { playbackSettingsStore } from '../../store/playbackSettingsStore';
import { playerStore } from '../../store/playerStore';
import { __test, installNowPlayingWidgetService } from '../nowPlayingWidgetService';

const onAndroid = Platform.OS === 'android' ? describe : describe.skip;
const onIos = Platform.OS === 'ios' ? describe : describe.skip;
const flush = () => new Promise((resolve) => setImmediate(resolve));

const track = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, title: `Song ${id}`, artist: 'Band', coverArt: `al-${id}`, isDir: false, ...extra }) as never;

const lastState = () => mockSetState.mock.calls[mockSetState.mock.calls.length - 1][0];
const emit = (action: string) => mockActionListeners.forEach((l) => l(action));

beforeEach(() => {
  jest.clearAllMocks();
  mockCacheListeners.clear();
  mockActionListeners.length = 0;
  mockHasWidgets.mockReturnValue(true);
  mockResolveCached.mockResolvedValue(null);
  playerStore.setState({ currentTrack: null, playbackState: 'idle' });
  playbackSettingsStore.setState({ repeatMode: 'off' });
});

afterEach(() => {
  __test.reset();
});

onAndroid('installNowPlayingWidgetService', () => {
  it('pushes labels and the empty state at install, and only installs once', async () => {
    installNowPlayingWidgetService();
    installNowPlayingWidgetService();
    await flush();

    expect(mockSetLabels).toHaveBeenCalledTimes(1);
    expect(mockSetLabels.mock.calls[0][0]).toMatchObject({
      nothingPlaying: i18n.t('nothingPlaying'),
      play: i18n.t('play'),
      shuffle: i18n.t('shuffleQueue'),
    });
    expect(mockSetState).toHaveBeenCalledTimes(1);
    expect(mockSetState).toHaveBeenCalledWith(null);
    expect(mockActionListeners).toHaveLength(1);
  });

  it('pushes the current track with its cached cover, play state and repeat mode', async () => {
    mockResolveCached.mockResolvedValue('file:///cache/al-a.jpg');
    playbackSettingsStore.setState({ repeatMode: 'one' });
    playerStore.setState({ currentTrack: track('a'), playbackState: 'buffering' });

    installNowPlayingWidgetService();
    await flush();

    expect(mockResolveCached).toHaveBeenCalledWith('al-a', 600, { sourceFallback: true });
    expect(lastState()).toEqual({
      title: 'Song a',
      artist: 'Band',
      cover: 'file:///cache/al-a.jpg',
      playing: true,
      repeat: 'one',
    });
  });

  it('re-pushes on track, play state and repeat changes, and skips unchanged updates', async () => {
    installNowPlayingWidgetService();
    playerStore.setState({ currentTrack: track('a'), playbackState: 'playing' });
    await flush();
    const after = mockSetState.mock.calls.length;

    // Progress ticks change the store without changing anything the widget shows.
    playerStore.setState({ position: 12 } as never);
    await flush();
    expect(mockSetState).toHaveBeenCalledTimes(after);

    playerStore.setState({ playbackState: 'paused' });
    await flush();
    expect(lastState()).toMatchObject({ playing: false });

    // Loading a restored queue is not playing, as in the mini player.
    playerStore.setState({ playbackState: 'loading' });
    await flush();
    expect(lastState()).toMatchObject({ playing: false });

    playbackSettingsStore.setState({ repeatMode: 'all' });
    await flush();
    expect(lastState()).toMatchObject({ repeat: 'all' });

    playerStore.setState({ currentTrack: track('b', { artist: undefined }) });
    await flush();
    expect(lastState()).toMatchObject({ title: 'Song b', artist: '' });

    playbackSettingsStore.setState({ playbackRate: 1.5 } as never);
    await flush();
    expect(lastState()).toMatchObject({ title: 'Song b' });
  });

  it('shows the empty state when the queue is cleared', async () => {
    playerStore.setState({ currentTrack: track('a') });
    installNowPlayingWidgetService();
    await flush();

    playerStore.setState({ currentTrack: null });
    await flush();

    expect(lastState()).toBeNull();
  });

  it('fetches a missing cover and re-pushes when it lands', async () => {
    playerStore.setState({ currentTrack: track('a') });
    installNowPlayingWidgetService();
    await flush();

    expect(lastState()).toMatchObject({ cover: null });
    expect(mockEnsureCached).toHaveBeenCalledWith('al-a');

    mockResolveCached.mockResolvedValue('file:///cache/al-a.jpg');
    mockCacheListeners.get('al-a')!();
    await flush();

    expect(lastState()).toMatchObject({ cover: 'file:///cache/al-a.jpg' });
    expect(mockCacheListeners.has('al-a')).toBe(false);
  });

  it('watches only the current track cover', async () => {
    playerStore.setState({ currentTrack: track('a') });
    installNowPlayingWidgetService();
    await flush();
    playerStore.setState({ currentTrack: track('a', { title: 'Same id' }), playbackState: 'playing' });
    await flush();
    expect(mockEnsureCached).toHaveBeenCalledTimes(1);

    playerStore.setState({ currentTrack: track('b') });
    await flush();

    expect([...mockCacheListeners.keys()]).toEqual(['al-b']);
  });

  it('skips cover work while no widget is placed, and fetches it when one asks for an update', async () => {
    mockHasWidgets.mockReturnValue(false);
    playerStore.setState({ currentTrack: track('a') });
    installNowPlayingWidgetService();
    await flush();

    expect(mockResolveCached).not.toHaveBeenCalled();
    expect(lastState()).toMatchObject({ cover: null });

    mockHasWidgets.mockReturnValue(true);
    mockResolveCached.mockResolvedValue('file:///cache/al-a.jpg');
    emit('update');
    await flush();

    expect(lastState()).toMatchObject({ cover: 'file:///cache/al-a.jpg' });
  });

  it('a track without cover art gets no cover', async () => {
    playerStore.setState({ currentTrack: track('a', { coverArt: undefined }) });
    installNowPlayingWidgetService();
    await flush();

    expect(lastState()).toMatchObject({ cover: null });
    expect(mockResolveCached).not.toHaveBeenCalled();
  });

  it('drops a push overtaken by a newer one while resolving its cover', async () => {
    let release: (uri: string | null) => void = () => {};
    mockResolveCached.mockImplementationOnce(() => new Promise((r) => (release = r)));
    playerStore.setState({ currentTrack: track('a') });
    installNowPlayingWidgetService();

    playerStore.setState({ currentTrack: track('b') });
    await flush();
    release('file:///cache/al-a.jpg');
    await flush();

    expect(lastState()).toMatchObject({ title: 'Song b' });
    expect(mockSetState.mock.calls.some(([s]) => s?.title === 'Song a')).toBe(false);
  });

  it('keeps the last state when resolving the cover fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockResolveCached.mockRejectedValueOnce(new Error('disk'));
    playerStore.setState({ currentTrack: track('a') });
    installNowPlayingWidgetService();
    await flush();

    expect(mockSetState).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('[nowPlayingWidgetService] push failed:', expect.any(Error));
    warn.mockRestore();
  });

  it('runs each widget button through the player', async () => {
    installNowPlayingWidgetService();
    emit('playPause');
    emit('previous');
    emit('next');
    emit('repeat');
    emit('shuffle');
    emit('unknown');
    await flush();

    expect(mockPlayer.togglePlayPause).toHaveBeenCalledTimes(1);
    expect(mockPlayer.skipToPrevious).toHaveBeenCalledTimes(1);
    expect(mockPlayer.skipToNext).toHaveBeenCalledTimes(1);
    expect(mockPlayer.cycleRepeatMode).toHaveBeenCalledTimes(1);
    expect(mockPlayer.shuffleQueue).toHaveBeenCalledTimes(1);
  });

  it('logs a failed button action', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockPlayer.skipToNext.mockRejectedValueOnce(new Error('nope'));
    installNowPlayingWidgetService();
    emit('next');
    await flush();

    expect(warn).toHaveBeenCalledWith('[nowPlayingWidgetService] next failed:', expect.any(Error));
    warn.mockRestore();
  });

  it('re-pushes labels on a language change and stops everything on reset', async () => {
    installNowPlayingWidgetService();
    await flush();
    i18n.emit('languageChanged', 'en');
    expect(mockSetLabels).toHaveBeenCalledTimes(2);

    playerStore.setState({ currentTrack: track('a') });
    await flush();
    __test.reset();
    const calls = mockSetState.mock.calls.length;
    playerStore.setState({ currentTrack: track('b') });
    i18n.emit('languageChanged', 'en');
    await flush();

    expect(mockSetState).toHaveBeenCalledTimes(calls);
    expect(mockSetLabels).toHaveBeenCalledTimes(2);
    expect(mockRemoveListener).toHaveBeenCalledTimes(1);
    expect(mockCacheListeners.size).toBe(0);
  });
});

onIos('installNowPlayingWidgetService on iOS', () => {
  it('does nothing', async () => {
    installNowPlayingWidgetService();
    playerStore.setState({ currentTrack: track('a') });
    await flush();

    expect(mockSetLabels).not.toHaveBeenCalled();
    expect(mockSetState).not.toHaveBeenCalled();
    expect(mockActionListeners).toHaveLength(0);
  });
});
