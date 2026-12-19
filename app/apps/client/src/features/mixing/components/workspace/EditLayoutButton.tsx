import { useEditLayoutAction } from '~/features/workspace'
import { BarIconButton } from './BarIconButton'

/** Edit layout, as on the Bible's and the songs' pages: drag, resize and hide the Mixing panes. */
export function EditLayoutButton() {
  const action = useEditLayoutAction('mixing')
  return (
    <BarIconButton
      label={action.label}
      pressed={action.active}
      onClick={action.onSelect}
      testId={action.testId ?? 'workspace-edit-layout'}
    >
      {action.icon}
    </BarIconButton>
  )
}
