import { MixingRequestError } from '../service/MixingRequestError'

const KEY_BY_STATUS: Record<number, string> = {
  403: 'errors.noPermission',
  409: 'errors.notConnected',
  502: 'errors.consoleRefused',
}

/** The `mixing` text that tells the operator why a request failed, in plain words. */
export function mixingErrorKey(error: unknown): string {
  return error instanceof MixingRequestError
    ? (KEY_BY_STATUS[error.status] ?? 'errors.generic')
    : 'errors.generic'
}
