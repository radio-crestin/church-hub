import type { DefaultAccountKey } from '~/features/users/types'

/** What the share dialog shares: a screen watched live, or the app as a user. */
export type ShareKind = 'screen' | 'access'

/**
 * Where the share dialog opens: a kind already chosen, a screen already
 * picked, the default account picked for an access link.
 */
export interface ShareStart {
  kind?: ShareKind
  screenId?: number
  account?: DefaultAccountKey
}
