import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'
import { TOUCH_BUTTON } from './touchButton'
import { useObsRelaySetup } from '../../hooks'

/** "Restore OBS": gives OBS its own stream settings back, once agreed to. */
export function RestoreObsButton({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation('livestream')
  const { restore, isChanging } = useObsRelaySetup(true)
  const [asking, setAsking] = useState(false)

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className={TOUCH_BUTTON}
        disabled={disabled || isChanging}
        onClick={() => setAsking(true)}
      >
        {t('sourceSettings.relay.obs.restore')}
      </Button>
      <ConfirmModal
        isOpen={asking}
        title={t('sourceSettings.relay.restoreConfirm.title')}
        message={t('sourceSettings.relay.restoreConfirm.message')}
        confirmLabel={t('sourceSettings.relay.restoreConfirm.confirm')}
        cancelLabel={t('sourceSettings.cancel')}
        onConfirm={() => {
          restore()
          setAsking(false)
        }}
        onCancel={() => setAsking(false)}
        testId="restore-obs-dialog"
      />
    </>
  )
}
