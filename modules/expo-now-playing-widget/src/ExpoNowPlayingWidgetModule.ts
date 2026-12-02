import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface ExpoNowPlayingWidgetInterface {
  setState(json: string | null): void;
  setLabels(json: string): void;
  hasWidgets(): boolean;
  addListener(event: 'onAction', listener: (event: { action: string }) => void): { remove: () => void };
}

const noop: ExpoNowPlayingWidgetInterface = {
  setState: () => {},
  setLabels: () => {},
  hasWidgets: () => false,
  addListener: () => ({ remove: () => {} }),
};

let module: ExpoNowPlayingWidgetInterface = noop;

// Android only: there is no iOS implementation, so iOS gets the no-op silently.
if (Platform.OS === 'android') {
  try {
    module = requireNativeModule('ExpoNowPlayingWidget');
  } catch {
    console.warn(
      '[expo-now-playing-widget] Native module not found. ' +
        'Run `npm run android` to rebuild with the native module.'
    );
  }
}

export default module;
