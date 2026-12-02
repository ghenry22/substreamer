import { fireEvent, render, screen } from '@testing-library/react-native';

import { AlphabetScroller } from '../AlphabetScroller';
import { fastScrollStore } from '../../store/fastScrollStore';

const point = { touchActive: true, startPageX: 0, startPageY: 0, startTimeStamp: 0 };
const touchHistory = {
  touchBank: [
    {
      ...point,
      currentPageX: 0,
      currentPageY: 0,
      currentTimeStamp: 0,
      previousPageX: 0,
      previousPageY: 0,
      previousTimeStamp: 0,
    },
  ],
  numberActiveTouches: 1,
  indexOfSingleActiveTouch: 0,
  mostRecentTimeStamp: 0,
};
const touch = { nativeEvent: { pageY: 0 }, touchHistory };

const renderScroller = () =>
  render(<AlphabetScroller activeLetters={new Set(['A', 'B'])} onLetterChange={() => {}} />);

beforeEach(() => fastScrollStore.setState({ isFastScrolling: false }));

describe('AlphabetScroller fast-scroll flag', () => {
  it('is set while dragging and cleared on release', () => {
    renderScroller();
    fireEvent(screen.getByText('A'), 'responderGrant', touch);
    expect(fastScrollStore.getState().isFastScrolling).toBe(true);

    fireEvent(screen.getByText('A'), 'responderRelease', touch);
    expect(fastScrollStore.getState().isFastScrolling).toBe(false);
  });

  it('is cleared when the gesture is taken away', () => {
    renderScroller();
    fireEvent(screen.getByText('A'), 'responderGrant', touch);
    fireEvent(screen.getByText('A'), 'responderTerminate', touch);
    expect(fastScrollStore.getState().isFastScrolling).toBe(false);
  });

  it('is cleared when the scroller unmounts mid-drag', () => {
    const r = renderScroller();
    fireEvent(screen.getByText('A'), 'responderGrant', touch);
    r.unmount();
    expect(fastScrollStore.getState().isFastScrolling).toBe(false);
  });
});
