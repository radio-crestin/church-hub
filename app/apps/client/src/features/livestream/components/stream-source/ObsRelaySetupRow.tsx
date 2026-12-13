import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'
import { ObsNotConnected } from './ObsNotConnected'
import { RestoreObsButton } from './RestoreObsButton'
import { TOUCH_BUTTON } from './touchButton'
import { useObsRelaySetup } from '../../hooks'

/**
 * Whether OBS streams to Church Hub, and the two changes Church Hub makes in
 * OBS's stream settings, each only after the user agrees.
 */
export function ObsRelaySetupRow({ locked }: { locked: boolean }) {
  const { t } = useTranslation('livestream')
  const { setup, error, pointToChurchHub, isChanging } = useObsRelaySetup(true)
  const [askSetUp, setAskSetUp] = useState(false)
  if (!setup) return null

  const state = !setup.connected
    ? 'notConnected'
    : setup.obsTooOld
      ? 'tooOld'
      : setup.usesChurchHub
        ? 'usesChurchHub'
        : setup.pointsToChurchHub
          ? 'outdated'
          : 'elsewhere'

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 py-2"
      data-testid="obs-relay-setup"
      data-state={state}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg-body">
          {state === 'notConnected' ? (
            <ObsNotConnected />
          ) : (
            t(`sourceSettings.relay.obs.${state}`, {
              version: setup.obsVersion,
            })
          )}
        </p>
        {error && (
          <p role="alert" className="mt-1 text-xs font-medium text-fg">
            {t('sourceSettings.relay.obs.failed', { error: error.message })}
          </p>
        )}
      </div>
      {setup.connected && (
        <div className="flex flex-wrap gap-2">
          {setup.canRestore && <RestoreObsButton disabled={locked} />}
          {!setup.usesChurchHub && !setup.obsTooOld && (
            <Button
              size="sm"
              className={TOUCH_BUTTON}
              disabled={locked || isChanging}
              onClick={() => setAskSetUp(true)}
            >
              {t('sourceSettings.relay.obs.setUp')}
            </Button>
          )}
        </div>
      )}
      <ConfirmModal
        isOpen={askSetUp}
        title={t('sourceSettings.relay.setUpConfirm.title')}
        message={t('sourceSettings.relay.setUpConfirm.message')}
        confirmLabel={t('sourceSettings.relay.setUpConfirm.confirm')}
        cancelLabel={t('sourceSettings.cancel')}
        onConfirm={() => {
          pointToChurchHub()
          setAskSetUp(false)
        }}
        onCancel={() => setAskSetUp(false)}
        testId="set-up-obs-dialog"
      />
    </div>
  )
}
