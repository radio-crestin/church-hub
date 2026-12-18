import { useEditLayoutAction } from '~/features/workspace'
import type { TooltipSide } from '~/ui/tooltip/placeTooltip'
import { BarIconButton } from './BarIconButton'

/** Edit layout, as on the Bible's and the songs' pages: drag, resize and hide the Mixing panes. */
export function EditLayoutButton({
  tooltipPosition,
}: {
  tooltipPosition?: TooltipSide
}) {
  const action = useEditLayoutAction('mixing')
  return (
    <BarIconButton
      label={action.label}
      pressed={action.active}
      onClick={action.onSelect}
      testId={action.testId ?? 'workspace-edit-layout'}
      tooltipPosition={tooltipPosition}
    >
      {action.icon}
    </BarIconButton>
  )
}
