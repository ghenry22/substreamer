/**
 * Feeds the Android "Now playing" home-screen widget (`modules/expo-now-playing-widget`) and
 * runs its buttons.
 *
 * The widget is native and renders what this pushes: the current track, its cover as a local
 * file, the play state, the repeat mode and translated labels. Its buttons come back as
 * events and go through the same player functions as the app's own controls. Android only;
 * the native module is a no-op elsewhere.
 */
import { Platform } from 'react-native';
import {
  addWidgetActionListener,
  hasWidgets,
  setWidgetLabels,
  setWidgetState,
  type NowPlayingWidgetAction,
} from 'expo-now-playing-widget';

import i18n from '../i18n/i18n';
import { playbackSettingsStore } from '../store/playbackSettingsStore';
import { playerStore, type PlaybackStatus } from '../store/playerStore';
import { ensureCached, resolveCachedImageUri, subscribeImageCacheUpdate } from './imageCacheService';
import {
  cycleRepeatMode,
  shuffleQueue,
  skipToNext,
  skipToPrevious,
  togglePlayPause,
} from './playerService';

const LOG_TAG = '[nowPlayingWidgetService]';
/** The source size: the widget scales it to the launcher's bitmap budget itself. */
const COVER_SIZE = 600;

/** The mini player's rule: buffering counts as playing, so a stall does not flip the button. */
const PLAYING_STATES: ReadonlySet<PlaybackStatus> = new Set(['playing', 'buffering']);

let installed = false;
let lastKey: string | null = null;
let pushSeq = 0;
let coverWatch: { id: string; unsubscribe: () => void } | null = null;
const disposers: Array<() => void> = [];

function watchCover(coverArtId: string): void {
  if (coverWatch?.id === coverArtId) return;
  coverWatch?.unsubscribe();
  coverWatch = {
    id: coverArtId,
    unsubscribe: subscribeImageCacheUpdate(coverArtId, () => {
      coverWatch?.unsubscribe();
      coverWatch = null;
      void push(true);
    }),
  };
  void ensureCached(coverArtId);
}

/** The cached cover file, or null. A missing one is fetched, and its arrival re-pushes. */
async function coverFor(coverArtId: string | undefined): Promise<string | null> {
  // No widget on screen: skip the cover work entirely; placing one asks for an update.
  if (!coverArtId || !hasWidgets()) return null;
  const uri = await resolveCachedImageUri(coverArtId, COVER_SIZE, { sourceFallback: true });
  if (uri) return uri;
  watchCover(coverArtId);
  return null;
}

/** Push the current state. Unchanged inputs are skipped unless `force`. */
async function push(force = false): Promise<void> {
  const { currentTrack, playbackState } = playerStore.getState();
  const repeat = playbackSettingsStore.getState().repeatMode;
  const playing = PLAYING_STATES.has(playbackState);
  const key = currentTrack ? `${currentTrack.id}|${playing}|${repeat}` : '';
  if (!force && key === lastKey) return;
  lastKey = key;
  const seq = ++pushSeq;

  if (!currentTrack) {
    setWidgetState(null);
    return;
  }
  try {
    const cover = await coverFor(currentTrack.coverArt);
    // A newer push started while this one resolved its cover.
    if (seq !== pushSeq) return;
    setWidgetState({
      title: currentTrack.title,
      artist: currentTrack.artist ?? '',
      cover,
      playing,
      repeat,
    });
  } catch (e) {
    // The widget keeps its last state; the next track or play-state change pushes again.
    console.warn(`${LOG_TAG} push failed:`, e);
  }
}

function pushLabels(): void {
  setWidgetLabels({
    nothingPlaying: i18n.t('nothingPlaying'),
    play: i18n.t('play'),
    pause: i18n.t('pause'),
    previous: i18n.t('previous'),
    next: i18n.t('next'),
    repeatOff: i18n.t('repeatOffLabel'),
    repeatAll: i18n.t('repeatAllLabel'),
    repeatOne: i18n.t('repeatOneLabel'),
    shuffle: i18n.t('shuffleQueue'),
    noCover: i18n.t('noCover'),
  });
}

const ACTIONS: Record<NowPlayingWidgetAction, () => Promise<void>> = {
  playPause: togglePlayPause,
  previous: skipToPrevious,
  next: skipToNext,
  repeat: cycleRepeatMode,
  shuffle: shuffleQueue,
  update: () => push(true),
};

function handleAction(action: NowPlayingWidgetAction): void {
  const run = ACTIONS[action];
  if (!run) return;
  run().catch((e) => {
    // A failed control leaves the player as it was; the widget still shows that state.
    console.warn(`${LOG_TAG} ${action} failed:`, e);
  });
}

/** Idempotent. Called from `playerBootstrap`, so it also runs on a headless launch. */
export function installNowPlayingWidgetService(): void {
  if (installed || Platform.OS !== 'android') return;
  installed = true;
  pushLabels();
  void push(true);

  i18n.on('languageChanged', pushLabels);
  const actions = addWidgetActionListener(handleAction);
  disposers.push(
    () => i18n.off('languageChanged', pushLabels),
    () => actions.remove(),
    playerStore.subscribe(() => void push()),
    playbackSettingsStore.subscribe((state, prev) => {
      if (state.repeatMode !== prev.repeatMode) void push();
    }),
  );
}

export const __test = {
  reset(): void {
    disposers.splice(0).forEach((d) => d());
    coverWatch?.unsubscribe();
    coverWatch = null;
    installed = false;
    lastKey = null;
    pushSeq = 0;
  },
};
