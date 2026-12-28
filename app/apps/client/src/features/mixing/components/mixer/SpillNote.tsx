import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface SpillNoteProps {
  /** The DCA whose channels are shown alone. */
  name: string
  /** It holds none. */
  isEmpty: boolean
  onEnd: () => void
}

/** Over the desk while it shows one DCA's channels alone: which, and the way back to all of it. */
export function SpillNote({ name, isEmpty, onEnd }: SpillNoteProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      role="status"
      data-testid="mixing-spill-note"
      className="flex shrink-0 items-center gap-2 px-1 text-sm text-fg-label"
    >
      <span className="min-w-0 truncate">
        {t(isEmpty ? 'mixer.spill.none' : 'mixer.spill.only', { name })}
      </span>
      <Button
        variant="raised"
        size="sm"
        onClick={onEnd}
        data-testid="mixing-spill-end"
        className="shrink-0"
      >
        {t('mixer.spill.end')}
      </Button>
    </div>
  )
}
