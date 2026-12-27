import { MixingRequestError } from '~/features/mixing/service/MixingRequestError'

const KEY_BY_STATUS: Record<number, string> = {
  403: 'errors.noPermission',
  404: 'errors.gone',
  409: 'errors.notConnected',
  502: 'errors.refused',
}

/** The `automations` text that says why a request failed; never the server's English. */
export const automationErrorKey = (error: unknown): string =>
  (error instanceof MixingRequestError && KEY_BY_STATUS[error.status]) ||
  'errors.generic'
