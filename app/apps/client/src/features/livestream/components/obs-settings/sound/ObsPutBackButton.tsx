import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'

interface ObsPutBackButtonProps {
  /** The date it goes back to, as people read it. */
  date: string
  disabled: boolean
  busy: boolean
  onPutBack: () => void
}

/** OBS put back as it was before Church Hub first set its sound, once agreed to. */
export function ObsPutBackButton({
  date,
  disabled,
  busy,
  onPutBack,
}: ObsPutBackButtonProps) {
  const { t } = useTranslation('livestream')
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => setAsking(true)}
        data-testid="obs-sound-put-back"
      >
        {busy && (
          <Loader2
            strokeWidth={1.5}
            aria-hidden
            className="mr-2 h-4 w-4 animate-spin"
          />
        )}
        {t('obsSettings.sound.putBack.action')}
      </Button>
      <ConfirmModal
        isOpen={asking}
        title={t('obsSettings.sound.putBack.title')}
        message={t('obsSettings.sound.putBack.message', { date })}
        confirmLabel={t('obsSettings.sound.putBack.action')}
        onConfirm={() => {
          setAsking(false)
          onPutBack()
        }}
        onCancel={() => setAsking(false)}
        testId="obs-sound-put-back-confirm"
      />
    </>
  )
}
