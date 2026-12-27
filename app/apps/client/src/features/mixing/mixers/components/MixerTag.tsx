import { Cpu, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MixerKind } from '../../types'

interface MixerTagProps {
  kind: MixerKind
  /** Its name; a console's is said in the tag's title too ("On the console XR18 Main"). */
  name?: string | null
  /** Shows its name too: a console other than the connected one, a virtual mixer other than the ready-made one. */
  showName?: boolean
  className?: string
}

/**
 * Which mixer something belongs to, as a quiet grey label: "Console" (the
 * desk in the room, over OSC) or "Virtual mixer" (Church Hub's processing
 * for the broadcast). Its title says it in full.
 */
export function MixerTag({
  kind,
  name,
  showName = false,
  className = '',
}: MixerTagProps) {
  const { t } = useTranslation('mixing')
  const Icon = kind === 'console' ? SlidersHorizontal : Cpu
  const title =
    kind === 'console'
      ? name
        ? t('mixers.onConsoleNamed', { name })
        : t('mixers.onConsole')
      : t('mixers.inVirtual')
  return (
    <span
      data-tooltip={title}
      data-testid="mixer-tag"
      data-mixer={kind}
      className={`inline-flex min-w-0 max-w-48 shrink-0 items-center gap-1 rounded-[5px] bg-field px-1.5 text-xs text-fg-hint ${className}`}
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className="h-3 w-3" />
      <span className="truncate">
        {kind === 'console' ? t('mixers.console') : t('mixers.virtual')}
        {showName && name && ` · ${name}`}
      </span>
    </span>
  )
}
