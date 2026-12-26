import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ProviderHeroButtons } from '~/ui/sign-in'
import { CloudBackupErrorText } from './CloudBackupErrorText'
import { useCloudBackupSignIn } from '../hooks/useCloudBackupSignIn'

/**
 * What cloud backups give, and the one button that signs in with Google and
 * turns them on, every day: a window over the app, for whoever has none
 * (see useCloudBackupOffer). Only "Not now" and Escape close it: a stray
 * press beside it is no answer.
 */
export function CloudBackupOffer({ onNotNow }: { onNotNow: () => void }) {
  const { t } = useTranslation('settings')
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { signIn, waiting, problem } = useCloudBackupSignIn({ automatic: true })

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      onClose={onNotNow}
      aria-labelledby={titleId}
      data-testid="cloud-backup-offer"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line bg-panel p-5 text-fg shadow-popover backdrop:bg-black/50 md:p-6"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {t('sections.backup.cloud.offer.title')}
      </h2>
      <p className="mt-2 text-sm text-fg-label">
        {t('sections.backup.cloud.offer.body')}
      </p>
      <div className="mt-5 flex flex-col gap-2.5">
        <ProviderHeroButtons
          providers={['google']}
          onChoose={() => void signIn()}
          busy={waiting}
          testId="cloud-backup-offer-sign-in"
        />
        {waiting && (
          <p role="status" className="text-center text-xs text-fg-hint">
            {t('sections.backup.cloud.off.waiting')}
          </p>
        )}
        {problem && (
          <CloudBackupErrorText>
            {t(`sections.backup.cloud.off.${problem}`)}
          </CloudBackupErrorText>
        )}
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => dialogRef.current?.close()}
          data-testid="cloud-backup-offer-not-now"
        >
          {t('sections.backup.cloud.offer.notNow')}
        </Button>
      </div>
    </dialog>
  )
}
