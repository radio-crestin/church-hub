import { createLogger } from '~/utils/logger'
import { forgetChurchBinding, listChurchBindings } from './churchBinding'
import { requestChurchMenu } from './churchMenuRequest'
import { memberRequest } from './memberRequest'
import { SIGN_IN_RETURN_PATH } from './signInPaths'
import { type PendingDeletion, savePendingSignIn } from './signInPending'
import { endWebSignIn } from './webSession'

const logger = createLogger('public-app')
const FAILED_KEY = 'church-hub-account-deletion-failed'

/** The answer to a deletion's confirming sign-in. */
export type DeletionReturn =
  | { kind: 'deleted'; appleRevokeFailed: boolean; churchIds: string[] }
  | { kind: 'deletionFailed'; error: string; returnTo: string }

/** A path of this site (never another origin's address). */
const ownPath = (path: string) =>
  path.startsWith('/') && !path.startsWith('//') ? path : '/'

/**
 * Starts deleting the signed-in account: the backend answers its
 * provider's sign-in (Google's or Apple's), where the same account signs
 * in again to confirm; it comes back to SIGN_IN_RETURN_PATH
 * (finishSignIn). `churchIds`: the churches it opens, forgotten here once
 * it is deleted.
 */
export async function startAccountDeletion(churchIds: string[]): Promise<void> {
  const nonce = crypto.randomUUID()
  const returnTo = `${window.location.pathname}${window.location.search}`
  savePendingSignIn({
    nonce,
    slug: null,
    add: false,
    rest: null,
    deletion: { returnTo, churchIds },
  })
  const { url } = await memberRequest<{ url: string }>(
    '/account/deletion',
    'POST',
    { returnUrl: `${window.location.origin}${SIGN_IN_RETURN_PATH}`, nonce },
  )
  window.location.assign(url)
}

/** What the provider's answer says of the deletion it confirms. */
export function deletionReturn(
  params: URLSearchParams,
  { returnTo, churchIds }: PendingDeletion,
): DeletionReturn {
  if (params.get('deleted') === '1') {
    const appleRevokeFailed = params.get('appleRevoke') === 'failed'
    return { kind: 'deleted', appleRevokeFailed, churchIds }
  }
  const error = params.get('error') ?? 'failed'
  return { kind: 'deletionFailed', error, returnTo: ownPath(returnTo) }
}

/**
 * The account is deleted: this browser signs out and forgets the churches
 * it opened with it, and the app starts (false) with its church menu
 * saying so.
 */
async function afterDeleted(
  answer: Extract<DeletionReturn, { kind: 'deleted' }>,
) {
  await endWebSignIn().catch((error: unknown) =>
    logger.warn('Signing out after the account was deleted failed', error),
  )
  for (const { churchId } of listChurchBindings()) {
    if (answer.churchIds.includes(churchId)) forgetChurchBinding(churchId)
  }
  requestChurchMenu({
    kind: 'deleted',
    appleRevokeFailed: answer.appleRevokeFailed,
  })
  return false
}

/** Not deleted: back to the page it was started from (true), which says why. */
function afterFailed(
  answer: Extract<DeletionReturn, { kind: 'deletionFailed' }>,
) {
  logger.warn(`Deleting the account failed: ${answer.error}`)
  sessionStorage.setItem(FAILED_KEY, answer.error)
  window.location.replace(answer.returnTo)
  return true
}

/** Carries on after the confirming sign-in: true when the browser goes elsewhere. */
export function finishAccountDeletion(
  answer: DeletionReturn,
): Promise<boolean> {
  if (answer.kind === 'deleted') return afterDeleted(answer)
  return Promise.resolve(afterFailed(answer))
}

/** Why the last deletion failed (`wrong_account`, …), taken; null for none. */
export function takeDeletionFailure(): string | null {
  const error = sessionStorage.getItem(FAILED_KEY)
  sessionStorage.removeItem(FAILED_KEY)
  return error
}
