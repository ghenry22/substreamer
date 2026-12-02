import { Platform } from 'react-native';

import ExpoNowPlayingWidgetModule from '../ExpoNowPlayingWidgetModule';
import { addWidgetActionListener, hasWidgets, setWidgetLabels, setWidgetState } from '../index';

const labels = {
  nothingPlaying: 'n',
  play: 'p',
  pause: 'q',
  previous: 'v',
  next: 'x',
  repeatOff: 'r0',
  repeatAll: 'r1',
  repeatOne: 'r2',
  shuffle: 's',
  noCover: 'c',
};
const state = { title: 'Song', artist: 'Band', cover: 'file:///c.jpg', playing: true, repeat: 'all' as const };

const onAndroid = Platform.OS === 'android' ? describe : describe.skip;
const onIos = Platform.OS === 'ios' ? describe : describe.skip;

onAndroid('on Android', () => {
  const native = jest.mocked(ExpoNowPlayingWidgetModule);

  beforeEach(() => jest.clearAllMocks());

  it('serialises state and labels to JSON for the native store', () => {
    setWidgetState(state);
    setWidgetLabels(labels);

    expect(JSON.parse(native.setState.mock.calls[0][0] as string)).toEqual(state);
    expect(JSON.parse(native.setLabels.mock.calls[0][0])).toEqual(labels);
  });

  it('passes null through for the empty state', () => {
    setWidgetState(null);
    expect(native.setState).toHaveBeenCalledWith(null);
  });

  it('reports whether widgets exist', () => {
    expect(hasWidgets()).toBe(false);
    native.hasWidgets.mockReturnValueOnce(true);
    expect(hasWidgets()).toBe(true);
  });

  it('unwraps the action from native events', () => {
    let emit: ((event: { action: string }) => void) | undefined;
    const remove = jest.fn();
    native.addListener.mockImplementationOnce((_event, fn) => {
      emit = fn;
      return { remove };
    });
    const listener = jest.fn();

    const sub = addWidgetActionListener(listener);
    emit?.({ action: 'next' });
    sub.remove();

    expect(native.addListener).toHaveBeenCalledWith('onAction', expect.any(Function));
    expect(listener).toHaveBeenCalledWith('next');
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

onIos('on iOS', () => {
  it('is a silent no-op', () => {
    const listener = jest.fn();
    expect(() => {
      setWidgetState(state);
      setWidgetState(null);
      setWidgetLabels(labels);
      addWidgetActionListener(listener).remove();
    }).not.toThrow();
    expect(hasWidgets()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});
