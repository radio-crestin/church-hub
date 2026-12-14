import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'

interface TryDemoMixerButtonProps {
  testId: string
}

/** Connects the demo mixer: a simulated X32, to try Mixing without a console. */
export function TryDemoMixerButton({ testId }: TryDemoMixerButtonProps) {
  const { t } = useTranslation('mixing')
  const { connect } = useConsoleConnection()

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={connect.isPending}
      onClick={() => connect.mutate({ kind: 'practice' })}
      data-testid={testId}
    >
      {t('setup.demo.try')}
    </Button>
  )
}
