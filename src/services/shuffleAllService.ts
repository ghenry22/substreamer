/**
 * The Library's shuffle-all: play the library in random order, up to the user's
 * "Shuffle All Limit". Follows the Library filters, so the Downloaded filter (which
 * offline mode turns on) only queues songs that can play without the server.
 */
import { downloadedSongRowToChild, listDownloadedSongs } from '../db/repository/downloads';
import { listAllStarredSongs } from '../db/repository/favorites';
import { listRandomSongs, songListRowToChild } from '../db/repository/songs';
import { playbackSettingsStore } from '../store/playbackSettingsStore';
import { playbackToastStore } from '../store/playbackToastStore';
import { getDb } from '../store/persistence/db';
import { shuffleArray } from '../utils/arrayHelpers';
import { playTrack } from './playerService';
import type { Child } from './subsonicService';

export interface ShuffleAllFilters {
  downloadedOnly: boolean;
  favoritesOnly: boolean;
}

async function pickSongs(filters: ShuffleAllFilters, limit: number | null): Promise<Child[]> {
  const db = getDb();
  if (!db) return [];
  // The whole library can be very large, so SQL picks the random subset there. The
  // filtered sets are bounded by what the user downloaded or starred.
  if (!filters.downloadedOnly && !filters.favoritesOnly) {
    return (await listRandomSongs(db, limit)).map((r) => songListRowToChild(r) as Child);
  }
  const songs = filters.favoritesOnly
    ? (await listAllStarredSongs(db, { downloadedOnly: filters.downloadedOnly })).map((s) => s.item)
    : (await listDownloadedSongs(db)).map(downloadedSongRowToChild);
  const shuffled = shuffleArray(songs);
  return limit === null ? shuffled : shuffled.slice(0, limit);
}

/** Start playing the shuffled library. With nothing to play it shows the failure toast,
 *  as `playTrack` does for a queue with nothing playable. */
export async function shuffleAll(filters: ShuffleAllFilters): Promise<void> {
  let queue: Child[];
  try {
    queue = await pickSongs(filters, playbackSettingsStore.getState().shuffleAllLimit);
  } catch (e) {
    // A failed read leaves the player as it was; the toast tells the user nothing started.
    console.warn('[shuffleAllService] picking songs failed:', e);
    queue = [];
  }
  if (queue.length === 0) {
    playbackToastStore.getState().fail();
    return;
  }
  await playTrack(queue[0], queue);
}
