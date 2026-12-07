import type { ChurchState } from './ChurchState'
import { CHURCH_STATE_INFO } from './encryptState'
import { openJson } from './openJson'

/** The reverse of encryptState; throws if the bytes were tampered with. */
export function decryptState(
  bytes: ArrayBuffer,
  churchId: string,
  secret: string
): Promise<ChurchState> {
  return openJson<ChurchState>(bytes, churchId, secret, CHURCH_STATE_INFO)
}
