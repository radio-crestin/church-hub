import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'
import {
  startAccountDeletion,
  takeDeletionFailure,
} from '../../service/accountDeletion'
import {
  readSignedInAccount,
  type SignedInAccount,
} from '../../service/readSignedInAccount'
import { endWebSignIn } from '../../service/webSession'
import { DeletionFailedNotice } from '../DeletionFailedNotice'
import { PublicPageShell } from '../PublicPageShell'
import { SignInButtons } from '../sign-in/SignInButtons'

/**
 * The account page (`/account`, the stores' "delete your account" link):
 * signed out, a sign-in that comes back here; signed in, the account and
 * deleting it, confirmed by signing the same account in again
 * (startAccountDeletion). Back here when that fails, saying why.
 */
export function AccountPage() {
  const { t } = useTranslation('publicApp')
  const [account, setAccount] = useState<SignedInAccount | null | undefined>(
    undefined,
  )
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [failure, setFailure] = useState(() => takeDeletionFailure())

  useEffect(() => {
    readSignedInAccount().then(setAccount, () => setAccount(null))
  }, [])

  const confirm = (signedIn: SignedInAccount) => {
    setStarting(true)
    setFailure(null)
    startAccountDeletion(signedIn.email, signedIn.churchIds).catch(() => {
      setStarting(false)
      setConfirming(false)
      setFailure({ error: 'failed', email: signedIn.email })
    })
  }

  const signOut = async () => {
    await endWebSignIn().catch(() => undefined)
    setAccount(null)
  }

  return (
    <PublicPageShell testId="account-page">
      <h1 className="text-base font-semibold text-fg">{t('account.title')}</h1>
      {failure && <DeletionFailedNotice failure={failure} />}
      {account === undefined ? (
        // The loading screen stays until the account is known (data-app-pending).
        <div aria-busy="true" data-app-pending className="h-11 w-full" />
      ) : account === null ? (
        <>
          <p className="text-sm text-fg-label">{t('account.signInPrompt')}</p>
          <div className="mt-2 w-full">
            <SignInButtons start={{ account: true }} testId="account-sign-in" />
          </div>
        </>
      ) : (
        <>
          <p className="break-all text-sm text-fg" data-testid="account-email">
            {account.email}
          </p>
          <p className="text-sm text-fg-label">{t('account.deleteHint')}</p>
          <div className="mt-2 flex w-full flex-col gap-2">
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              onClick={() => setConfirming(true)}
              data-testid="account-delete"
            >
              {t('account.delete')}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="w-full"
              onClick={() => void signOut()}
              data-testid="account-sign-out"
            >
              {t('account.signOut')}
            </Button>
          </div>
          <ConfirmModal
            isOpen={confirming}
            title={t('account.confirmTitle')}
            message={t('account.confirmMessage')}
            confirmLabel={t('account.delete')}
            cancelLabel={t('account.cancel')}
            variant="danger"
            isLoading={starting}
            testId="account-delete-confirm"
            onConfirm={() => confirm(account)}
            onCancel={() => setConfirming(false)}
          />
        </>
      )}
    </PublicPageShell>
  )
}
