import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'

interface PracticeMixerCardProps {
  isInUse: boolean
  canSetup: boolean
}

/** The pretend mixer, to learn and try Mixing without a real console. */
export function PracticeMixerCard({
  isInUse,
  canSetup,
}: PracticeMixerCardProps) {
  const { t } = useTranslation('mixing')
  const { connect } = useConsoleConnection()

  return (
    <SettingsSection
      testId="mixing-practice-mixer"
      title={t('setup.practice.title')}
      description={t('setup.practice.description')}
      actions={
        <Button
          variant="secondary"
          size="sm"
          disabled={!canSetup || isInUse || connect.isPending}
          onClick={() => connect.mutate({ kind: 'practice' })}
          data-testid="mixing-use-practice"
        >
          {isInUse ? t('setup.practice.inUse') : t('setup.practice.use')}
        </Button>
      }
    />
  )
}
