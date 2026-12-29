import { Cable, SlidersHorizontal, TriangleAlert, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { MixingNotice } from './MixingNotice'
import { useMixingConsole } from '../hooks/useMixingConsole'
import { useAddMixer } from '../mixers/hooks/useAddMixer'
import { useMixers } from '../mixers/hooks/useMixers'
import { NewVirtualMixerButton } from '../mixers/virtual/components/NewVirtualMixerButton'
import { VirtualMixerList } from '../mixers/virtual/components/VirtualMixerList'
import type { MixState } from '../types'

interface ConsoleGateProps {
  /** The page's strips; `frozen` while this user can't change them or the mixer isn't answering. */
  children: (mix: MixState, frozen: boolean) => ReactNode
}

/**
 * Shows the console's strips once it answers, or what to do when it doesn't:
 * open a virtual mixer, make one or add a console, wait while it connects, or check it while it isn't answering
 * (the last strips stay, frozen).
 */
export function ConsoleGate({ children }: ConsoleGateProps) {
  const { t } = useTranslation('mixing')
  const addMixer = useAddMixer()
  const { status, isLoading, mix, isConnected, canControl, canSetup } =
    useMixingConsole()
  const { data: mixers } = useMixers()
  const state = status?.state ?? 'disconnected'
  // The list below has only virtual mixers, and adding one takes the right to set up.
  const hasNoChoice =
    !canSetup && mixers?.every((mixer) => mixer.kind !== 'virtual')

  if (isLoading || (isConnected && !mix)) {
    return (
      <EmptyState icon={SlidersHorizontal} title={t('empty.loading')} panel />
    )
  }

  if (state === 'connecting') {
    return <EmptyState icon={Cable} title={t('empty.connecting')} panel />
  }

  if (state === 'reconnecting' && !mix) {
    return (
      <EmptyState
        icon={WifiOff}
        title={t('empty.notAnsweringTitle')}
        hint={t('empty.notAnsweringHint')}
        panel
      />
    )
  }

  if (state === 'disconnected' || !mix) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title={t(
          hasNoChoice ? 'empty.noMixerTitle' : 'empty.disconnectedTitle',
        )}
        hint={canSetup ? t('empty.disconnectedHint') : t('empty.askToConnect')}
        panel
        testId="mixing-no-console"
        action={
          <div className="mt-2 flex w-full flex-col items-center gap-4">
            <VirtualMixerList />
            {canSetup && (
              <span className="flex flex-wrap justify-center gap-2">
                <NewVirtualMixerButton size="sm" />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={addMixer}
                  data-testid="mixing-add-mixer"
                >
                  {t('empty.openSetup')}
                </Button>
              </span>
            )}
          </div>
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
      {isConnected && status?.noLevels && (
        <MixingNotice
          icon={TriangleAlert}
          tone="warning"
          testId="mixing-no-levels-notice"
        >
          {t('notice.noLevels')}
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
