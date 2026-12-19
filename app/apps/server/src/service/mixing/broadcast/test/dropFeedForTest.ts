import { MixingInputError } from '../../console/mixingErrors'
import { callBroadcast } from '../engine/callBroadcast'

/** Test servers only: ends a feed's ffmpeg as a crash would (the audio process starts it again). */
export async function dropFeedForTest(feed: unknown): Promise<void> {
  if (feed !== 'mix' && feed !== 'backup') {
    throw new MixingInputError('`feed` is "mix" or "backup"')
  }
  await callBroadcast('testFeedDrop', { feed })
}
