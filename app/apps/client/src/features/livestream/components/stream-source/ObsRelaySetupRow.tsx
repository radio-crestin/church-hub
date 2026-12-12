import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'
import { useObsRelaySetup } from '../../hooks'

/**
 * Whether OBS streams to Church Hub, and the two changes Church Hub makes in
 * OBS's stream settings, each only after the user agrees.
 */
export function ObsRelaySetupRow({ locked }: { locked: boolean }) {
  const { t } = useTranslation('livestream')
  const { setup, error, pointToChurchHub, restore, isChanging } =
    useObsRelaySetup(true)
  const [ask, setAsk] = useState<'setUp' | 'restore' | null>(null)
  if (!setup) return null

  const state = !setup.connected
    ? 'notConnected'
    : setup.usesChurchHub
      ? 'usesChurchHub'
      : 'elsewhere'

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 py-2"
      data-testid="obs-relay-setup"
      data-state={state}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg-body">
          {t(`sourceSettings.relay.obs.${state}`)}
        </p>
        {error && (
          <p role="alert" className="mt-1 text-xs font-medium text-fg">
            {t('sourceSettings.relay.obs.failed', { error: error.message })}
          </p>
        )}
      </div>
      {setup.connected && (
        <div className="flex flex-wrap gap-2">
          {setup.canRestore && (
            <Button
              variant="secondary"
              size="sm"
              disabled={locked || isChanging}
              onClick={() => setAsk('restore')}
            >
              {t('sourceSettings.relay.obs.restore')}
            </Button>
          )}
          {!setup.usesChurchHub && (
            <Button
              size="sm"
              disabled={locked || isChanging}
              onClick={() => setAsk('setUp')}
            >
              {t('sourceSettings.relay.obs.setUp')}
            </Button>
          )}
        </div>
      )}
      <ConfirmModal
        isOpen={ask === 'setUp'}
        title={t('sourceSettings.relay.setUpConfirm.title')}
        message={t('sourceSettings.relay.setUpConfirm.message')}
        confirmLabel={t('sourceSettings.relay.setUpConfirm.confirm')}
        cancelLabel={t('sourceSettings.cancel')}
        onConfirm={() => {
          pointToChurchHub()
          setAsk(null)
        }}
        onCancel={() => setAsk(null)}
        testId="set-up-obs-dialog"
      />
      <ConfirmModal
        isOpen={ask === 'restore'}
        title={t('sourceSettings.relay.restoreConfirm.title')}
        message={t('sourceSettings.relay.restoreConfirm.message')}
        confirmLabel={t('sourceSettings.relay.restoreConfirm.confirm')}
        cancelLabel={t('sourceSettings.cancel')}
        onConfirm={() => {
          restore()
          setAsk(null)
        }}
        onCancel={() => setAsk(null)}
        testId="restore-obs-dialog"
      />
    </div>
  )
}
