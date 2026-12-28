import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BarButton } from '../workspace/BarButton'

interface SpillNoteProps {
  /** The DCA whose channels are shown alone. */
  name: string
  /** It holds none. */
  isEmpty: boolean
  onEnd: () => void
}

/** In place of the desk's tabs while it shows one DCA's channels alone: the way back, and which DCA. */
export function SpillNote({ name, isEmpty, onEnd }: SpillNoteProps) {
  const { t } = useTranslation('mixing')
  const text = t(isEmpty ? 'mixer.spill.none' : 'mixer.spill.only', { name })
  return (
    <>
      <BarButton
        tooltip={t('mixer.spill.endInfo')}
        onClick={onEnd}
        testId="mixing-spill-end"
      >
        <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        {t('mixer.spill.end')}
      </BarButton>
      <span
        role="status"
        data-tooltip={text}
        data-testid="mixing-spill-note"
        className="min-w-0 truncate text-sm font-medium text-fg"
      >
        {text}
      </span>
    </>
  )
}
