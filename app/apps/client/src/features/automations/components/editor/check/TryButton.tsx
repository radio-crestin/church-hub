import { useTranslation } from 'react-i18next'

import type { MixValue } from '~/features/mixing/types'
import { Button } from '~/ui/button'
import { useTry } from '../../../hooks/useTry'
import type { MixerRef } from '../../../types'

interface TryButtonProps {
  mixer: MixerRef | null
  /** The connected mixer's name, which it is tried on. */
  mixerName: string
  values: MixValue[]
}

/** Sets the automation on the mixer for 30 seconds, then the mixer goes back by itself, or at a press. */
export function TryButton({ mixer, mixerName, values }: TryButtonProps) {
  const { t } = useTranslation('automations')
  const { secondsLeft, start, end, isPending } = useTry()
  const trying = secondsLeft !== null
  return (
    <>
      <Button
        variant={trying ? 'outline' : 'secondary'}
        disabled={isPending}
        onClick={() => (trying ? end() : start({ mixer, values }))}
        className="mt-3 w-full tabular-nums"
        data-testid="automation-try"
      >
        {trying
          ? t('editor.check.trying', { count: secondsLeft })
          : t('editor.check.try')}
      </Button>
      <p role="status" className="mt-2 text-xs text-fg-hint">
        {trying
          ? t('editor.check.tryingHint', { mixer: mixerName })
          : t('editor.check.tryHint')}
      </p>
    </>
  )
}
