import type { ReactNode } from 'react'

import { AttentionDot } from '~/ui/attention-dot'
import { HeaderIconButton } from '~/ui/button'
import type { TooltipSide } from '~/ui/tooltip/placeTooltip'
import { useInfo } from '../../hooks/useInfoLine'

interface BarIconButtonProps {
  /** Its name, also its tooltip and info line: "Undo Lead Vox · Fader (Ctrl+Z)". */
  label: string
  /** For a pane toggle: whether it is open. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  testId: string
  /** Beside it on a stripe; below it in the bar. */
  tooltipPosition?: TooltipSide
  /** What waits for the person there: a blue dot, and said after its name. */
  attention?: string
  children: ReactNode
}

/** A control bar or stripe icon button that also explains itself on the info line. */
export function BarIconButton({
  label,
  testId,
  attention,
  children,
  ...props
}: BarIconButtonProps) {
  const named = attention ? `${label} · ${attention}` : label
  const infoProps = useInfo(named)
  return (
    <HeaderIconButton
      label={named}
      data-testid={testId}
      className="relative"
      {...infoProps}
      {...props}
    >
      {children}
      {attention && <AttentionDot testId={`${testId}-attention`} />}
    </HeaderIconButton>
  )
}
