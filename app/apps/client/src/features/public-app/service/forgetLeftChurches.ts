import { forgetChurchDatabase } from '~/features/browser-server'
import { deleteDeviceChatKeys } from '~/features/chat-keys/service/deleteDeviceChatKeys'
import { createLogger } from '~/utils/logger'
import {
  clearLeftChurchId,
  getLeftChurchIds,
  listChurchBindings,
} from './churchBinding'

const logger = createLogger('public-app')

/** Churches this device left or was removed from (and didn't join again): nothing of them stays, its chat keys neither. */
export async function forgetLeftChurches(): Promise<void> {
  const kept = new Set(listChurchBindings().map((binding) => binding.churchId))
  for (const churchId of getLeftChurchIds()) {
    if (!kept.has(churchId)) {
      await deleteDeviceChatKeys(churchId).catch((error) =>
        logger.warn('Could not delete a left church’s chat keys', error),
      )
    }
    if (kept.has(churchId) || (await forgetChurchDatabase(churchId))) {
      clearLeftChurchId(churchId)
    }
  }
}
