/**
 * Turns a church's encrypted chat log on or off, as the admin page's switch
 * does, with the same S3_* settings and SYNC_SECRET as the service: for a
 * self-hosted service without the admin page.
 *
 *   S3_ENDPOINT=… S3_BUCKET=… [S3_STATE_BUCKET=…] S3_ACCESS_KEY_ID=… \
 *   S3_SECRET_ACCESS_KEY=… SYNC_SECRET=… \
 *     bun scripts/setChatLog.ts <churchId> on|off
 *
 * The service sees it within its church cache's 15 s.
 */
import { setChatLogEnabled } from '../src/chat/setChatLogEnabled'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { Bindings } from '../src/types'

const [churchId, choice] = process.argv.slice(2)
if (!churchId || (choice !== 'on' && choice !== 'off')) {
  console.error('usage: bun scripts/setChatLog.ts <churchId> on|off')
  process.exit(2)
}
const store = createSyncStore(process.env as unknown as Bindings)
const { before, after } = await setChatLogEnabled(store, churchId, choice === 'on')
console.log(`chat log of ${churchId}: ${before ? 'on' : 'off'} -> ${after ? 'on' : 'off'}`)
