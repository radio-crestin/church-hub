import type { SharedServer } from '~/features/browser-server'
import { tunnelFetch } from '~/features/remote-access'
import type { LibraryLoading } from '~/features/sync/service/getLibraryLoading'
import { createLogger } from '~/utils/logger'

const logger = createLogger('public-app')

/** A church's first copy takes a slow phone a minute or two; it is not waited for past this. */
const READ_MS = 5 * 60 * 1000
const LOOK_EVERY_MS = 2000
/** No internet: what was changed here is tried again this often. */
const SEND_AGAIN_MS = 30_000

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Whether the copy holds the whole church: it needs no internet to open. */
async function isRead({ tunnel, userToken }: SharedServer): Promise<boolean> {
  const response = await tunnelFetch(
    tunnel,
    new Request('http://church-pc.invalid/api/sync/library-loading'),
    userToken,
  )
  if (!response.ok) return false
  const { data } = (await response.json()) as { data?: LibraryLoading }
  return !!data && !data.church && !data.songs && !data.bible
}

/**
 * The app runs on the church computer now: this device's own copy of the
 * church goes on behind it until it holds the whole church (`onRead`: the
 * next start opens on it at once) and sent what was changed on it, then
 * its server stops.
 */
export async function leaveOwnCopy(
  server: SharedServer,
  sendUnsent: () => Promise<boolean>,
  onRead: () => void,
): Promise<void> {
  const until = Date.now() + READ_MS
  let read = await isRead(server)
  while (!read && Date.now() < until) {
    await wait(LOOK_EVERY_MS)
    read = await isRead(server)
  }
  if (read) onRead()
  while (!(await sendUnsent())) await wait(SEND_AGAIN_MS)
  await server.leave()
  logger.info(`Left this device's own copy of the church, whole: ${read}`)
}
