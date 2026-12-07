import { useTranslation } from 'react-i18next'

import { useSyncStatus } from '~/features/sync'
import { Button } from '~/ui/button'

interface CloudStepNextProps {
  onNext: () => void
}

/**
 * The cloud step's Next, once cloud sync is on; until then the step's own
 * "Use only on this computer" is the way on.
 */
export function CloudStepNext({ onNext }: CloudStepNextProps) {
  const { t } = useTranslation('onboarding')
  const { data: status } = useSyncStatus()

  if (!status?.cloud) return null
  return <Button onClick={onNext}>{t('next')}</Button>
}
