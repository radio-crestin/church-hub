import { useTranslation } from 'react-i18next'

import { OwnerChurchList } from './OwnerChurchList'
import { OwnerSessionElsewhere } from './OwnerSessionElsewhere'
import { OwnerSignInButtons } from './OwnerSignInButtons'
import type { OwnerSignIn, OwnerSignInIntent } from '../service'

interface CloudRecoverCardProps {
  signIn: OwnerSignIn
  waitingFor: OwnerSignInIntent | null
  /** The owner signed in to recover, in this app: their churches are listed. */
  ownerEmail: string | null
  /** The owner signed in here as another user: says why nothing is listed. */
  elsewhere?: boolean
  disabled?: boolean
}

/**
 * A church set up on another PC: sign in with the account that owns
 * it, then pick it from that account's churches to use it here.
 */
export function CloudRecoverCard({
  signIn,
  waitingFor,
  ownerEmail,
  elsewhere = false,
  disabled = false,
}: CloudRecoverCardProps) {
  const { t } = useTranslation('settings')

  return (
    <div className="rounded-xl border border-line p-4">
      <h4 className="text-sm font-medium text-fg">
        {t('sections.cloudSync.recover.title')}
      </h4>
      <p className="mt-0.5 mb-3 text-xs text-fg-hint">
        {t('sections.cloudSync.recover.description')}
      </p>
      {ownerEmail ? (
        <>
          <p className="mb-2 text-xs text-fg-label">
            {t('sections.cloudSync.owner.signedInAs', { email: ownerEmail })}
          </p>
          <OwnerChurchList currentChurchId={null} />
        </>
      ) : (
        <>
          {elsewhere && <OwnerSessionElsewhere />}
          <OwnerSignInButtons
            onSignIn={(provider) => signIn('manage', { provider })}
            waiting={waitingFor === 'manage'}
            disabled={disabled || waitingFor !== null}
            testId="cloud-recover"
          />
        </>
      )}
    </div>
  )
}
