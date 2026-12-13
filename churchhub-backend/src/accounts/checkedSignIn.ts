import { providerOf } from '../sync/owner/accountSubject'
import { signInProviders } from '../sync/owner/signInProviders'
import { isAllowedReturnUrl } from '../sync/owner/isAllowedReturnUrl'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import type { AccountProvider } from './Accounts'
import type { SignInFlow } from './signInFlow'

/** What a client asks a sign-in for. */
export interface SignInRequest {
  provider: string | undefined
  returnUrl: string | undefined
  nonce: string | undefined
  backupChallenge?: string
  /** A deletion confirmed by signing this account in again (startAccountDeletion); never from a query. */
  deleteSubject?: string
}

/** base64url SHA-256: 43 characters. */
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/
const NONCE = /^[A-Za-z0-9_-]{16,128}$/

/** The provider asked for, Google when none is named (released apps name none): 503 when it isn't set up here. */
function readProvider(env: Bindings, { provider, deleteSubject }: SignInRequest): AccountProvider {
  const asked = deleteSubject ? providerOf(deleteSubject) : (provider ?? 'google')
  if (asked !== 'google' && asked !== 'apple' && asked !== 'email') {
    throw new SyncError(400, 'invalid_request', 'provider is not supported')
  }
  if (!signInProviders(env).includes(asked)) {
    throw new SyncError(503, 'not_configured', `Signing in with ${asked} is not configured`)
  }
  return asked
}

/** The flow a client's sign-in request starts, checked: an allowed return address and a nonce. */
export function checkedSignIn(env: Bindings, request: SignInRequest): SignInFlow {
  const { returnUrl, nonce, backupChallenge, deleteSubject } = request
  if (!returnUrl || !isAllowedReturnUrl(returnUrl, env.ALLOWED_ORIGINS)) {
    throw new SyncError(400, 'invalid_request', 'returnUrl is not allowed')
  }
  if (!nonce || !NONCE.test(nonce)) {
    throw new SyncError(400, 'invalid_request', 'nonce is required')
  }
  if (backupChallenge !== undefined && !CHALLENGE.test(backupChallenge)) {
    throw new SyncError(400, 'invalid_request', 'backupChallenge is invalid')
  }
  return {
    provider: readProvider(env, request),
    returnUrl,
    nonce,
    ...(backupChallenge && { backupChallenge }),
    ...(deleteSubject && { deleteSubject }),
    createdAt: Date.now(),
  }
}
