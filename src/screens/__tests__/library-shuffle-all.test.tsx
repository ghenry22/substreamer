jest.mock('../../store/persistence/kvStorage', () =>
  require('../../store/persistence/__mocks__/kvStorage'),
);

jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));

jest.mock('../album-library-list', () => ({ AlbumLibraryListScreen: () => null }));
jest.mock('../playlist-list', () => ({ PlaylistListScreen: () => null }));
jest.mock('../song-library-list', () => ({ SongLibraryListScreen: () => null }));
jest.mock('../artist-list', () => ({ ArtistListScreen: () => null }));
jest.mock('../../components/ShuffleAllButton', () => {
  const { Text } = require('react-native');
  return {
    ShuffleAllButton: (p: { downloadedOnly: boolean; favoritesOnly: boolean }) => (
      <Text testID="shuffle-all">{`${p.downloadedOnly}:${p.favoritesOnly}`}</Text>
    ),
  };
});

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { Child } from 'subsonic-api';

import { ensureNormalizedSchema } from '../../db/createNormalizedTables';
import { upsertSongs } from '../../db/repository/songs';
import { fastScrollStore } from '../../store/fastScrollStore';
import { filterBarStore } from '../../store/filterBarStore';
import { layoutPreferencesStore } from '../../store/layoutPreferencesStore';
import { getDb } from '../../store/persistence/db';
import * as dbModule from '../../store/persistence/db';
import { syncStatusStore } from '../../store/syncStatusStore';
import { LibraryScreen } from '../library';

const db = () => getDb()!;

beforeAll(() => {
  ensureNormalizedSchema(db());
});

beforeEach(async () => {
  filterBarStore.setState({ downloadedOnly: false, favoritesOnly: false });
  await db().runAsync('DELETE FROM songs');
});

const addSong = () => upsertSongs(db(), [{ id: 's1', title: 'One', isDir: false } as Child]);

describe('LibraryScreen shuffle-all button', () => {
  it('appears once the library has songs, and passes the filters through', async () => {
    await addSong();
    filterBarStore.setState({ downloadedOnly: true });
    const r = render(<LibraryScreen />);
    await waitFor(() => expect(r.getByTestId('shuffle-all').props.children).toBe('true:false'));
  });

  it('is hidden while the library has no songs, and appears after a sync adds some', async () => {
    const r = render(<LibraryScreen />);
    await waitFor(() => expect(r.queryByText('Albums')).not.toBeNull());
    await act(async () => {});
    expect(r.queryByTestId('shuffle-all')).toBeNull();

    await addSong();
    act(() => syncStatusStore.setState({ libraryLastUpdatedAt: Date.now() }));
    await waitFor(() => expect(r.queryByTestId('shuffle-all')).not.toBeNull());
  });

  it('is hidden on Playlists, and on Artists under the Downloaded filter', async () => {
    await addSong();
    const r = render(<LibraryScreen />);
    await waitFor(() => expect(r.queryByTestId('shuffle-all')).not.toBeNull());

    fireEvent.press(r.getByText('Playlists'));
    await waitFor(() => expect(r.queryByTestId('shuffle-all')).toBeNull());

    fireEvent.press(r.getByText('Artists'));
    await waitFor(() => expect(r.queryByTestId('shuffle-all')).not.toBeNull());

    act(() => filterBarStore.setState({ downloadedOnly: true }));
    await waitFor(() => expect(r.queryByTestId('shuffle-all')).toBeNull());
  });

  it('hides while an A-Z scroller is dragged, and returns after', async () => {
    await addSong();
    const r = render(<LibraryScreen />);
    await waitFor(() => expect(r.queryByTestId('shuffle-all')).not.toBeNull());

    act(() => fastScrollStore.getState().setFastScrolling(true));
    expect(r.queryByTestId('shuffle-all')).toBeNull();

    act(() => fastScrollStore.getState().setFastScrolling(false));
    expect(r.queryByTestId('shuffle-all')).not.toBeNull();
  });

  it('stays hidden without a database or when counting fails', async () => {
    await addSong();
    const spy = jest.spyOn(dbModule, 'getDb').mockReturnValue(null);
    const r = render(<LibraryScreen />);
    await waitFor(() => expect(r.queryByText('Albums')).not.toBeNull());
    await act(async () => {});
    expect(r.queryByTestId('shuffle-all')).toBeNull();
    r.unmount();

    spy.mockReturnValue({
      ...db(),
      getFirstAsync: () => Promise.reject(new Error('disk')),
      getAllAsync: () => Promise.reject(new Error('disk')),
    } as never);
    const r2 = render(<LibraryScreen />);
    await waitFor(() => expect(r2.queryByText('Albums')).not.toBeNull());
    await act(async () => {});
    expect(r2.queryByTestId('shuffle-all')).toBeNull();
    spy.mockRestore();
  });

});

describe('LibraryScreen layout toggle', () => {
  it('flips the layout of whichever segment is showing', async () => {
    const r = render(<LibraryScreen />);
    const flip = () => act(() => filterBarStore.getState().layoutToggle?.onToggle());
    const cases = [
      ['Albums', 'albumLayout'],
      ['Artists', 'artistLayout'],
      ['Playlists', 'playlistLayout'],
      ['Songs', 'songLayout'],
    ] as const;
    for (const [segment, key] of cases) {
      fireEvent.press(r.getByText(segment));
      const before = layoutPreferencesStore.getState()[key];
      await waitFor(() => expect(filterBarStore.getState().layoutToggle?.layout).toBe(before));
      flip();
      expect(layoutPreferencesStore.getState()[key]).toBe(before === 'list' ? 'grid' : 'list');
      flip();
      expect(layoutPreferencesStore.getState()[key]).toBe(before);
    }
  });
});
