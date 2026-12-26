import type { ChangeNotice } from './cloud/committedChanges'
import { broadcastChatKeysChanged } from '../../websocket'
import { readChatKeyRing } from '../chat-keys/readChatKeyRing'
import { type HeavyJobOptions, runHeavyJob } from '../heavy-work/runHeavyJob'
import { noticeSongsIndexed } from '../songs/noticeSongsIndexed'

/** Past this many songs, reading all of them again is quicker. */
const MANY_SONGS = 2_000

/** What the server hears from a sync's helper as it goes. */
export type SyncNews =
  | { type: 'songs'; songIds: number[] }
  | { type: 'committed'; notice: ChangeNotice }

interface SyncJobOptions {
  signal?: AbortSignal
  onAsk?: (question: any) => unknown
  onCommitted?: (notice: ChangeNotice) => void
  /** Hears the songs it wrote or removed, a piece at a time. */
  onSongs?: (songIds: number[]) => void
}

/**
 * Runs a sync's heavy job. What the server keeps in memory of the library
 * learns what the job changed, however it ended: the pieces it wrote stay.
 */
export async function runSyncJob<Result>(
  job: 'cloud-sync-round' | 'drive-sync',
  task: unknown,
  { signal, onAsk, onCommitted, onSongs }: SyncJobOptions = {},
): Promise<Result> {
  const chatKeys = readChatKeyRing().length
  const songs = new Set<number>()
  const onTell: HeavyJobOptions['onTell'] = (message) => {
    const news = message as SyncNews
    if (news.type === 'committed') return onCommitted?.(news.notice)
    for (const id of news.songIds) songs.add(id)
    onSongs?.(news.songIds)
  }
  try {
    return await runHeavyJob<Result>(job, task, { signal, onAsk, onTell })
  } finally {
    if (songs.size > 0) {
      void noticeSongsIndexed(songs.size > MANY_SONGS ? 'all' : [...songs])
    }
    // Someone who left the church's chat: the pages fetch its new key.
    if (readChatKeyRing().length !== chatKeys) broadcastChatKeysChanged()
  }
}
