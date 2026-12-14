import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { SetupCard } from './SetupCard'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'
import type { MixingStatus } from '../../types'
import { consoleTitle } from '../../utils/consoleTitle'

interface CurrentConsoleCardProps {
  status: MixingStatus | undefined
  canSetup: boolean
}

/** The console this computer uses, how it answers, and Disconnect. */
export function CurrentConsoleCard({
  status,
  canSetup,
}: CurrentConsoleCardProps) {
  const { t } = useTranslation('mixing')
  const { disconnect } = useConsoleConnection()
  const mixer = status?.console

  if (!mixer) {
    return (
      <SetupCard
        testId="mixing-current-console"
        title={t('setup.current.title')}
        description={t('setup.current.none')}
      />
    )
  }

  const details =
    mixer.kind === 'practice'
      ? [t('setup.demo.note')]
      : [
          `${mixer.host}:${mixer.port}`,
          mixer.firmware &&
            t('setup.current.firmware', { version: mixer.firmware }),
        ].filter(Boolean)

  return (
    <SetupCard
      testId="mixing-current-console"
      title={t('setup.current.title')}
      description={
        <>
          <span className="font-medium text-fg">{consoleTitle(mixer, t)}</span>
          {' · '}
          {t(`state.${status.state}`)}
          {status.error && (
            <span className="mt-1 block">
              {t(`setup.errors.${status.error}`)}
            </span>
          )}
        </>
      }
      actions={
        canSetup && (
          <Button
            variant="secondary"
            size="sm"
            disabled={disconnect.isPending}
            onClick={() => disconnect.mutate(undefined)}
            data-testid="mixing-disconnect"
          >
            {t('setup.current.disconnect')}
          </Button>
        )
      }
    >
      {details.length > 0 && (
        <p className="text-xs tabular-nums text-fg-hint">
          {details.join(' · ')}
        </p>
      )}
    </SetupCard>
  )
}
