import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useAutomationsGate } from '../hooks/useAutomationsGate'
import type { AutomationType } from '../types'

interface HeldBackHintProps {
  /** Their group; left out when pausing it doesn't stop them. */
  type?: AutomationType
  /** The automations this setting makes, as the Automations page keys them. */
  keys: string[]
}

/**
 * Under a setting that does something by itself: that the Automations page
 * holds it back now (off, or its group paused), with the way there. Nothing
 * while it runs.
 */
export function HeldBackHint({ type, keys }: HeldBackHintProps) {
  const { t } = useTranslation('automations')
  const { data: gate } = useAutomationsGate()
  if (!gate || keys.length === 0) return null
  const off = keys.some((key) => gate.off.includes(key))
  const paused = type !== undefined && gate.paused.includes(type)
  if (!off && !paused) return null
  return (
    <p
      className="py-1.5 text-xs text-warning"
      data-testid="automation-held-back"
    >
      {off ? t('links.offHere') : t('links.pausedHere')}{' '}
      <Link to="/automations" className="underline underline-offset-2">
        {t('links.open')}
      </Link>
    </p>
  )
}
