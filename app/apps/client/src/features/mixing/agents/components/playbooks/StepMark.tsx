import { Check, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PlaybookStepState } from '../../playbookTypes'

interface StepMarkProps {
  number: number
  state: PlaybookStepState
  /** Ticks the step done, or clears its mark; absent when it can't be ticked here. */
  onToggle?: () => void
}

const LOOK: Record<PlaybookStepState, string> = {
  verified: 'bg-field text-fg',
  done: 'bg-field text-fg',
  recheck: 'bg-field text-fg',
  current: 'bg-fg text-panel',
  todo: 'bg-field text-fg-label',
  skipped: 'border border-dashed border-line-strong text-fg-hint',
}

/**
 * A step's check mark: its number until it is done, a check once it is
 * (seen by Church Hub or marked), an arrow to check it again. A button that
 * ticks it or clears it when the person may; Church Hub's own checks can't
 * be unticked by hand.
 */
export function StepMark({ number, state, onToggle }: StepMarkProps) {
  const { t } = useTranslation('mixing')
  const checked = state === 'verified' || state === 'done'
  const face =
    state === 'recheck' ? (
      <RotateCcw aria-hidden strokeWidth={2} className="h-3 w-3" />
    ) : checked ? (
      <Check aria-hidden strokeWidth={2} className="h-3 w-3" />
    ) : (
      number
    )
  const look = `flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums ${LOOK[state]}`
  if (!onToggle || state === 'verified') {
    return (
      <span data-testid="mixing-playbook-step-mark" className={look}>
        {face}
      </span>
    )
  }
  const marked = state === 'done' || state === 'skipped'
  return (
    <button
      type="button"
      data-testid="mixing-playbook-step-mark"
      aria-pressed={marked}
      aria-label={t(
        marked ? 'agents.playbooks.mark.clear' : 'agents.playbooks.mark.done',
        { step: number },
      )}
      onClick={onToggle}
      className={`${look} hover:ring-1 hover:ring-line-strong focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-8 max-md:w-8`}
    >
      {face}
    </button>
  )
}
