import { getAppRuntime } from '~/features/app-runtime'
import { getChurchBinding } from '~/features/public-app/service/churchBinding'
import type { CloudChatTarget } from '../types'

/** The church's cloud chat log, as this device's church and user reach it. */
export function churchChatTarget(): CloudChatTarget | null {
  const binding = getChurchBinding()
  if (!binding) return null
  return {
    serviceUrl: binding.serviceUrl,
    churchId: binding.churchId,
    token: binding.token,
    userUuid: binding.userId ?? null,
    userName: binding.account?.user.name ?? '',
  }
}

/**
 * Where this device reaches the church's cloud chat log: a joined device
 * running the church in its browser (the PC is off, or out of reach).
 * Null anywhere the PC serves the app: there, chat goes through it.
 */
export function readCloudChatTarget(): CloudChatTarget | null {
  return getAppRuntime() === 'browser' ? churchChatTarget() : null
}
