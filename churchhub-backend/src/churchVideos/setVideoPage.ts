import type { SharedScreenHub } from '../sharedScreens/types'
import { randomId } from '../sync/randomId'
import type { SyncStore } from '../sync/state/ChurchState'
import { savePagePointer } from './pagePointer'
import { publishVideoMessage } from './publishVideoMessage'
import type { ChurchVideos } from './types'
import { updateChurchVideos } from './updateChurchVideos'
import { hashOfToken, videoChannels, videoKeys } from './videoKeys'

/**
 * Gives the church's secret page a new link, or (`on` false) turns it off.
 * The link before stops at once: its pointer goes, and pages opened with
 * it close. The church's record decides which link is current, so a
 * pointer left behind by a failed delete opens nothing.
 */
export async function setVideoPage(
  store: SyncStore,
  hub: SharedScreenHub | undefined,
  churchId: string,
  on: boolean
): Promise<ChurchVideos['page']> {
  const page = on ? { token: `vp_${randomId(32)}`, createdAt: Date.now() } : null
  if (page) await savePagePointer(store, page.token, churchId)
  const { before, after } = await updateChurchVideos(store, churchId, (record) =>
    record.page || page ? { ...record, page } : record
  )
  if (after === before) return after.page
  await publishVideoMessage(hub, videoChannels.page(churchId), {
    type: 'page-link',
    opensWith: page && (await hashOfToken(page.token)),
  })
  if (before.page) await store.states.delete(await videoKeys.byPage(before.page.token))
  return after.page
}
