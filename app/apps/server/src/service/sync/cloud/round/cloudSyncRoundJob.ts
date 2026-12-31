import { syncRound } from './syncRound'
import type { RoundRequest, RoundResult, RoundTask } from './types'
import { aliveWhile } from '../../../heavy-work/aliveWhile'
import type { HeavyJob } from '../../../heavy-work/types'
import type { SyncNews } from '../../runSyncJob'
import { getCloudIdentity } from '../cloudIdentityStore'
import { onChangesCommitted } from '../committedChanges'
import {
  type SyncServiceResponse,
  sendThroughServer,
} from '../syncServiceRequest'

/**
 * A whole round, however large: it reads the church's changes and writes them
 * here itself, and hands what goes up to the server, compressed, to send.
 */
export const cloudSyncRoundJob: HeavyJob<RoundTask, RoundResult> = async (
  { heldBack, readsAgain },
  work,
) => {
  const identity = await getCloudIdentity()
  if (!identity) throw new Error('not_connected')
  const tell = (news: SyncNews) => work.tell(news)
  sendThroughServer((method, path, body) => {
    const request: RoundRequest = {
      method,
      path,
      ...(body !== undefined && {
        gzippedJson: Bun.gzipSync(JSON.stringify(body)),
      }),
    }
    return work.ask(request) as Promise<SyncServiceResponse<unknown>>
  })
  onChangesCommitted((notice) => tell({ type: 'committed', notice }))
  return aliveWhile(work, () =>
    syncRound(identity, {
      heldBack,
      readsAgain,
      onSongs: (songIds) => tell({ type: 'songs', songIds }),
    }),
  )
}
