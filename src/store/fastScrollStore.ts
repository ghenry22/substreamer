/**
 * Whether the user is dragging an A-Z scroller. Set by `AlphabetScroller`; the Library
 * hides its shuffle button meanwhile, as Auxio does, so the button never sits under the
 * finger or the letters.
 */
import { create } from 'zustand';

interface FastScrollState {
  isFastScrolling: boolean;
  setFastScrolling: (isFastScrolling: boolean) => void;
}

export const fastScrollStore = create<FastScrollState>((set) => ({
  isFastScrolling: false,
  setFastScrolling: (isFastScrolling) => set({ isFastScrolling }),
}));
