import { Cable, SlidersHorizontal, Unplug, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { MixingNotice } from './MixingNotice'
import { TryDemoMixerButton } from './setup/TryDemoMixerButton'
import { useMixingConsole } from '../hooks/useMixingConsole'
import type { MixState } from '../types'

interface ConsoleGateProps {
  onOpenSetup: () => void
  /** The page's strips; `frozen` while this user can't change them or the mixer isn't answering. */
  children: (mix: MixState, frozen: boolean) => ReactNode
}

/**
 * Shows the console's strips once it answers, or what to do when it doesn't:
 * connect one, wait while it connects, or check it while it isn't answering
 * (the last strips stay, frozen).
 */
export function ConsoleGate({ onOpenSetup, children }: ConsoleGateProps) {
  const { t } = useTranslation('mixing')
  const { status, isLoading, mix, isConnected, canControl, canSetup } =
    useMixingConsole()
  const state = status?.state ?? 'disconnected'

  if (isLoading || (isConnected && !mix)) {
    return <EmptyState icon={SlidersHorizontal} title={t('empty.loading')} />
  }

  if (state === 'connecting') {
    return <EmptyState icon={Cable} title={t('empty.connecting')} />
  }

  if (state === 'reconnecting' && !mix) {
    return (
      <EmptyState
        icon={WifiOff}
        title={t('empty.notAnsweringTitle')}
        hint={t('empty.notAnsweringHint')}
      />
    )
  }

  if (state === 'disconnected' || !mix) {
    return (
      <EmptyState
        icon={Unplug}
        title={t('empty.disconnectedTitle')}
        hint={canSetup ? t('empty.disconnectedHint') : t('empty.askToConnect')}
        action={
          canSetup && (
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                onClick={onOpenSetup}
                data-testid="mixing-open-setup"
              >
                {t('empty.openSetup')}
              </Button>
              <TryDemoMixerButton testId="mixing-empty-try-demo" />
            </div>
          )
        }
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {state === 'reconnecting' && (
        <MixingNotice icon={WifiOff} testId="mixing-frozen-notice">
          {t('notice.notAnswering')}
        </MixingNotice>
      )}
      {!canControl && (
        <MixingNotice testId="mixing-view-only-notice">
          {t('notice.viewOnly')}
        </MixingNotice>
      )}
      {children(mix, !isConnected || !canControl)}
    </div>
  )
}
