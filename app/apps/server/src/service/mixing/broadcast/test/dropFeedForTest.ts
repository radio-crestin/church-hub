import { callBroadcast } from '../engine/callBroadcast'

/** Test servers only: ends the feed for whoever reads it, as a crash would. */
export async function dropFeedForTest(): Promise<void> {
  await callBroadcast('testFeedDrop')
}
