jest.mock('../../store/persistence/kvStorage', () =>
  require('../../store/persistence/__mocks__/kvStorage'),
);

const mockPlayTrack = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../playerService', () => ({
  playTrack: (...a: unknown[]) => mockPlayTrack(...a),
}));

const mockRandom = jest.fn();
const mockDownloaded = jest.fn();
const mockStarred = jest.fn();
jest.mock('../../db/repository/songs', () => ({
  ...jest.requireActual('../../db/repository/songs'),
  listRandomSongs: (...a: unknown[]) => mockRandom(...a),
}));
jest.mock('../../db/repository/downloads', () => ({
  ...jest.requireActual('../../db/repository/downloads'),
  listDownloadedSongs: (...a: unknown[]) => mockDownloaded(...a),
}));
jest.mock('../../db/repository/favorites', () => ({
  ...jest.requireActual('../../db/repository/favorites'),
  listAllStarredSongs: (...a: unknown[]) => mockStarred(...a),
}));

import { playbackSettingsStore } from '../../store/playbackSettingsStore';
import { playbackToastStore } from '../../store/playbackToastStore';
import * as db from '../../store/persistence/db';
import { shuffleAll } from '../shuffleAllService';

const row = (id: string) => ({ id, title: `Song ${id}`, artist: 'Band', album_id: 'al' });
const ids = () => (mockPlayTrack.mock.calls[0][1] as Array<{ id: string }>).map((c) => c.id);
const none = { downloadedOnly: false, favoritesOnly: false };

beforeEach(() => {
  jest.clearAllMocks();
  playbackSettingsStore.setState({ shuffleAllLimit: 500 });
  mockRandom.mockResolvedValue([row('a'), row('b'), row('c')]);
  mockDownloaded.mockResolvedValue([row('d1'), row('d2'), row('d3')]);
  mockStarred.mockResolvedValue(['f1', 'f2', 'f3'].map((id) => ({ id, starred: 1, item: { id, title: id } })));
});

describe('shuffleAll', () => {
  it('asks SQL for the limit from the whole library and plays from its first song', async () => {
    await shuffleAll(none);

    expect(mockRandom).toHaveBeenCalledWith(expect.anything(), 500);
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(mockPlayTrack.mock.calls[0][0]).toMatchObject({ id: 'a' });
  });

  it('passes no limit through for the whole library', async () => {
    playbackSettingsStore.setState({ shuffleAllLimit: null });
    await shuffleAll(none);
    expect(mockRandom).toHaveBeenCalledWith(expect.anything(), null);
  });

  it('shuffles only downloaded songs under the Downloaded filter, capped', async () => {
    playbackSettingsStore.setState({ shuffleAllLimit: 100 });
    await shuffleAll({ downloadedOnly: true, favoritesOnly: false });
    expect(ids().sort()).toEqual(['d1', 'd2', 'd3']);
    expect(mockRandom).not.toHaveBeenCalled();

    jest.clearAllMocks();
    playbackSettingsStore.setState({ shuffleAllLimit: 2 as never });
    await shuffleAll({ downloadedOnly: true, favoritesOnly: false });
    expect(ids()).toHaveLength(2);
  });

  it('shuffles favourites under the Favorites filter, passing the Downloaded filter on', async () => {
    playbackSettingsStore.setState({ shuffleAllLimit: null });
    await shuffleAll({ downloadedOnly: true, favoritesOnly: true });

    expect(mockStarred).toHaveBeenCalledWith(expect.anything(), { downloadedOnly: true });
    expect(ids().sort()).toEqual(['f1', 'f2', 'f3']);
    expect(mockDownloaded).not.toHaveBeenCalled();
  });

  it('shows the failure toast when nothing matches', async () => {
    const fail = jest.spyOn(playbackToastStore.getState(), 'fail');
    mockDownloaded.mockResolvedValue([]);
    await shuffleAll({ downloadedOnly: true, favoritesOnly: false });

    expect(mockPlayTrack).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledTimes(1);
  });

  it('logs and shows the failure toast when the read fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const fail = jest.spyOn(playbackToastStore.getState(), 'fail');
    mockRandom.mockRejectedValue(new Error('disk'));
    await shuffleAll(none);

    expect(warn).toHaveBeenCalledWith('[shuffleAllService] picking songs failed:', expect.any(Error));
    expect(fail).toHaveBeenCalledTimes(1);
    expect(mockPlayTrack).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('does nothing without a database', async () => {
    const fail = jest.spyOn(playbackToastStore.getState(), 'fail');
    jest.spyOn(db, 'getDb').mockReturnValueOnce(null);
    await shuffleAll(none);

    expect(mockRandom).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledTimes(1);
  });
});
