import { Cpu, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MixerKind } from '../../types'

interface MixerTagProps {
  kind: MixerKind
  /** The console's name, said in the tag's title ("On the console XR18 Main"). */
  name?: string | null
  /** Shows the console's name too: a change made on a console other than the connected one. */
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
      title={title}
      data-testid="mixer-tag"
      data-mixer={kind}
      className={`inline-flex min-w-0 max-w-48 shrink-0 items-center gap-1 rounded-[5px] bg-field px-1.5 text-xs text-fg-hint ${className}`}
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className="h-3 w-3" />
      <span aria-hidden="true" className="truncate">
        {kind === 'console' ? t('mixers.console') : t('mixers.virtual')}
        {showName && name && ` · ${name}`}
      </span>
      <span className="sr-only">{title}</span>
    </span>
  )
}
