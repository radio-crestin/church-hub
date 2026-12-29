import { keepAsOldSignIn } from './deviceSignIns'
import { getDatabase } from '../../db'
import { users } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { isLanAccessOn } from '../lan-access'
import { getSetting, upsertSetting } from '../settings'
import { replaceUserToken } from '../users/replaceUserToken'

const logger = createLogger('device-sign-ins')
const DONE_KEY = 'open_sign_ins_renewed'

/** When this computer's network was encrypted, in epoch ms; null: not yet. */
export function signInsRenewedAt(): number | null {
  const value = getSetting('app_settings', DONE_KEY)?.value
  return value ? Number(value) : null
}

/**
 * Once, at the first start with the network encrypted: until now every
 * sign-in crossed the church network readable, so each account gets a new
 * code. The one it had still signs in (Settings › Phones ends them), but
 * never opens a terminal: anyone may have copied it. An installation no
 * other device ever reached sent nobody anything, and keeps its own.
 */
export function renewOpenSignIns(): void {
  if (signInsRenewedAt() !== null) return
  const everyone = isLanAccessOn()
    ? getDatabase().select({ id: users.id }).from(users).all()
    : []
  getDatabase().transaction(() => {
    for (const { id } of everyone) {
      keepAsOldSignIn(id)
      replaceUserToken(id)
    }
    upsertSetting('app_settings', { key: DONE_KEY, value: String(Date.now()) })
  })
  logger.info(`Accounts with a new sign-in code: ${everyone.length}`)
}
