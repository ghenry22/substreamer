jest.mock('../../store/persistence/kvStorage', () =>
  require('../../store/persistence/__mocks__/kvStorage'),
);

let mockFinish: () => void = () => {};
const mockShuffleAll = jest.fn(() => new Promise<void>((resolve) => (mockFinish = resolve)));
jest.mock('../../services/shuffleAllService', () => ({
  shuffleAll: (...a: unknown[]) => mockShuffleAll(...(a as [])),
}));

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ShuffleAllButton } from '../ShuffleAllButton';
import { themeStore } from '../../store/themeStore';

describe('ShuffleAllButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    themeStore.setState({ primaryColor: null });
  });

  it('shuffles with the given filters and ignores taps until that finishes', async () => {
    render(<ShuffleAllButton downloadedOnly favoritesOnly={false} />);
    const button = screen.getByLabelText('Shuffle all');

    fireEvent.press(button);
    fireEvent.press(button);
    expect(mockShuffleAll).toHaveBeenCalledTimes(1);
    expect(mockShuffleAll).toHaveBeenCalledWith({ downloadedOnly: true, favoritesOnly: false });

    await act(async () => mockFinish());
    fireEvent.press(button);
    expect(mockShuffleAll).toHaveBeenCalledTimes(2);
  });

  it('is filled with the selected accent colour', () => {
    themeStore.setState({ primaryColor: '#ff6600' });
    render(<ShuffleAllButton downloadedOnly={false} favoritesOnly={false} />);
    const style = StyleSheet.flatten(screen.getByLabelText('Shuffle all').props.style);
    expect(style.backgroundColor).toBe('#ff6600');
  });
});
