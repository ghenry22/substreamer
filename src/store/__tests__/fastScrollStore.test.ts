import { fastScrollStore } from '../fastScrollStore';

it('tracks whether an A-Z scroller is being dragged', () => {
  expect(fastScrollStore.getState().isFastScrolling).toBe(false);
  fastScrollStore.getState().setFastScrolling(true);
  expect(fastScrollStore.getState().isFastScrolling).toBe(true);
  fastScrollStore.getState().setFastScrolling(false);
  expect(fastScrollStore.getState().isFastScrolling).toBe(false);
});
