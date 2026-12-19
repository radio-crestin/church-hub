import { useTranslation } from 'react-i18next'

import { useInfoLineText } from '../../hooks/useInfoLine'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixSelection } from '../../hooks/useMixSelection'
import { targetLabel } from '../../utils/targetLabel'

/**
 * One line at the bottom-left explaining what is under the pointer or has
 * focus; otherwise it names the selected strip.
 */
export function InfoLine() {
  const { t } = useTranslation('mixing')
  const text = useInfoLineText()
  const { selected } = useMixSelection()
  const { mix } = useMixingConsole()
  const resting = selected
    ? t('info.selected', { name: targetLabel(selected, mix, t) })
    : t('info.idle')

  return (
    <p
      aria-live="polite"
      data-testid="mixing-info-line"
      className="min-h-4 shrink-0 truncate px-1 text-xs text-fg-hint max-md:hidden"
    >
      {text ?? resting}
    </p>
  )
}
