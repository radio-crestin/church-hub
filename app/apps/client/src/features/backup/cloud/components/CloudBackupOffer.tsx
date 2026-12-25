import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CloudBackupErrorText } from './CloudBackupErrorText'
import { useCloudBackupSignIn } from '../hooks/useCloudBackupSignIn'

interface CloudBackupOfferProps {
  /** Names the box it is shown in. */
  titleId: string
  onNotNow: () => void
  /** Quieter buttons, where the box around it has a main button of its own. */
  isQuiet?: boolean
}

/**
 * What cloud backups give, and the one button that signs in with Google and
 * turns them on, every day. Only the words and the buttons: the box around
 * them belongs to whoever shows it (see useCloudBackupOffer).
 */
export function CloudBackupOffer({
  titleId,
  onNotNow,
  isQuiet = false,
}: CloudBackupOfferProps) {
  const { t } = useTranslation('settings')
  const { signIn, waiting, problem } = useCloudBackupSignIn({ automatic: true })

  return (
    <div className="text-sm text-fg" data-testid="cloud-backup-offer">
      <h2 id={titleId} className="font-medium">
        {t('sections.backup.cloud.offer.title')}
      </h2>
      <p className="mt-1 text-fg-hint">
        {t('sections.backup.cloud.offer.body')}
      </p>
      {waiting && (
        <p role="status" className="mt-2 text-fg-label">
          {t('sections.backup.cloud.off.waiting')}
        </p>
      )}
      {problem && (
        <div className="mt-2">
          <CloudBackupErrorText>
            {t(`sections.backup.cloud.off.${problem}`)}
          </CloudBackupErrorText>
        </div>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button
          variant={isQuiet ? 'ghost' : 'secondary'}
          size="sm"
          className="max-lg:h-11 max-lg:px-5"
          onClick={onNotNow}
          data-testid="cloud-backup-offer-not-now"
        >
          {t('sections.backup.cloud.offer.notNow')}
        </Button>
        <Button
          variant={isQuiet ? 'secondary' : 'primary'}
          size="sm"
          className="max-lg:h-11 max-lg:px-5"
          disabled={waiting}
          onClick={() => void signIn()}
          data-testid="cloud-backup-offer-sign-in"
        >
          {waiting && (
            <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />
          )}
          {t('sections.backup.cloud.offer.signIn')}
        </Button>
      </div>
    </div>
  )
}
