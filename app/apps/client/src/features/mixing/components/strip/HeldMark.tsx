import { Hand } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixLocks } from '../../hooks/useMixLocks'
import { useResumeMixLocks } from '../../hooks/useResumeMixLocks'
import type { MixStrip } from '../../types'
import { isStripLock } from '../../utils/isStripLock'

interface HeldMarkProps {
  strip: MixStrip
  name: string
  /** Resume is offered only to who may change the mixer while it answers. */
  canResume: boolean
}

/**
 * A strip moved by hand stays as the operator left it: automation leaves it
 * alone until Resume. Keeps its height when nothing is held, so faders line up.
 */
export function HeldMark({ strip, name, canResume }: HeldMarkProps) {
  const { t } = useTranslation('mixing')
  const { data: locks = [] } = useMixLocks(true)
  const resume = useResumeMixLocks()
  const held = locks.filter((lock) => isStripLock(lock, strip))

  if (held.length === 0) return <span aria-hidden="true" className="h-7" />
  if (!canResume) {
    return (
      <span className="flex h-7 items-center gap-1 text-xs text-fg-label">
        <Hand strokeWidth={2} className="h-3 w-3" />
        {t('strip.held')}
      </span>
    )
  }
  return (
    <button
      type="button"
      data-tooltip={t('strip.resumeLabel', { name })}
      aria-label={t('strip.resumeLabel', { name })}
      disabled={resume.isPending}
      onClick={() => resume.mutate(held.map((lock) => lock.key))}
      data-testid={`mixing-strip-${strip.id}-resume`}
      className="flex h-7 w-full items-center justify-center gap-1 rounded-md bg-field text-xs text-fg-label transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
    >
      <Hand strokeWidth={2} className="h-3 w-3" />
      {t('strip.resume')}
    </button>
  )
}
