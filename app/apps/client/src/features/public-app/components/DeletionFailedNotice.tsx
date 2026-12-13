import { useTranslation } from 'react-i18next'

import type { DeletionFailure } from '../service/accountDeletion'

/**
 * Why the account wasn't deleted: another account confirmed (it isn't kept
 * signed in), naming the one to sign in with; or it just failed.
 */
export function DeletionFailedNotice({
  failure,
}: {
  failure: DeletionFailure
}) {
  const { t } = useTranslation('publicApp')
  const key = failure.error === 'wrong_account' ? 'wrongAccount' : 'failed'
  return (
    <p
      role="alert"
      className="text-sm font-medium text-fg"
      data-testid="delete-account-failed"
    >
      {t(`deletion.${key}`, { email: failure.email })}
    </p>
  )
}
