jest.mock('../../../store/persistence/kvStorage', () =>
  require('../../../store/persistence/__mocks__/kvStorage'),
);

import { fireEvent, render, screen } from '@testing-library/react-native';

import { ShuffleAllLimitCard } from '../ShuffleAllLimitCard';
import { playbackSettingsStore } from '../../../store/playbackSettingsStore';

describe('ShuffleAllLimitCard', () => {
  beforeEach(() => {
    playbackSettingsStore.setState({ shuffleAllLimit: 500 });
  });

  it('shows the title, hint and current limit', () => {
    render(<ShuffleAllLimitCard />);
    expect(screen.getByText('Shuffle All Limit')).toBeTruthy();
    expect(screen.getByText(/adds to the queue/)).toBeTruthy();
    expect(screen.getByText('500 songs (default)')).toBeTruthy();
  });

  it('stores the picked limit, including no limit', () => {
    render(<ShuffleAllLimitCard />);
    fireEvent.press(screen.getByText('500 songs (default)'));
    fireEvent.press(screen.getByText('1,000 songs'));
    expect(playbackSettingsStore.getState().shuffleAllLimit).toBe(1000);

    fireEvent.press(screen.getByText('1,000 songs'));
    fireEvent.press(screen.getByText('No limit'));
    expect(playbackSettingsStore.getState().shuffleAllLimit).toBeNull();
  });
});
