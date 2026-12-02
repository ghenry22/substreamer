import ExpoNowPlayingWidgetModule from './ExpoNowPlayingWidgetModule';

export type WidgetRepeatMode = 'off' | 'all' | 'one';

/** What the widget shows. `cover` is a local file URI, or null. */
export interface NowPlayingWidgetState {
  title: string;
  artist: string;
  cover: string | null;
  playing: boolean;
  repeat: WidgetRepeatMode;
}

/** Strings the native widget shows, already translated. */
export interface NowPlayingWidgetLabels {
  nothingPlaying: string;
  play: string;
  pause: string;
  previous: string;
  next: string;
  repeatOff: string;
  repeatAll: string;
  repeatOne: string;
  shuffle: string;
  noCover: string;
}

/**
 * A widget button press, or `update`: a widget was placed or refreshed and wants the
 * current state again.
 */
export type NowPlayingWidgetAction = 'playPause' | 'previous' | 'next' | 'repeat' | 'shuffle' | 'update';

/** Replace what every placed widget shows; null shows the empty state. */
export function setWidgetState(state: NowPlayingWidgetState | null): void {
  ExpoNowPlayingWidgetModule.setState(state ? JSON.stringify(state) : null);
}

export function setWidgetLabels(labels: NowPlayingWidgetLabels): void {
  ExpoNowPlayingWidgetModule.setLabels(JSON.stringify(labels));
}

/** Whether at least one widget is on a home screen. */
export function hasWidgets(): boolean {
  return ExpoNowPlayingWidgetModule.hasWidgets();
}

export function addWidgetActionListener(
  listener: (action: NowPlayingWidgetAction) => void,
): { remove: () => void } {
  return ExpoNowPlayingWidgetModule.addListener('onAction', (event) =>
    listener(event.action as NowPlayingWidgetAction),
  );
}
