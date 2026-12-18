import { useTranslation } from 'react-i18next'

import type { RingOutUndo } from '../../ringout/types'

/** What an undo put back, and what it kept because someone moved it since or the console refused. */
export function UndoResultText({ result }: { result: RingOutUndo }) {
  const { t } = useTranslation('mixing')
  return (
    <p className="text-sm text-fg-label" data-testid="room-ringout-undo-result">
      {[
        t('rooms.ringout.undo.restored', { count: result.restored }),
        result.refused.length > 0 &&
          t('rooms.ringout.undo.refused', { count: result.refused.length }),
        result.failed && t('rooms.ringout.undo.failed'),
      ]
        .filter(Boolean)
        .join(' ')}
    </p>
  )
}
