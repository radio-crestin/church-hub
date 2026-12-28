import { Camera, Flag, type LucideIcon, Redo2, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixLocators } from '../../hooks/useMixLocators'
import { openMarker } from '../../hooks/useOpenMarker'
import { useSceneActions } from '../../hooks/useSceneActions'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'
import { saveMixLocator } from '../../service/mixLocators'
import { nextMarkerName } from '../../utils/nextMarkerName'

interface Tool {
  id: string
  icon: LucideIcon
  text: string
  /** What it does, in full. */
  label: string
  disabled: boolean
  onClick: () => void
}

/**
 * Over the changes, by name: keep the mix as it is now (a snapshot), or flag
 * this moment (a marker, open to write its note). Both go in the list. On a
 * phone undo and redo are here too; on a computer they are in the control bar.
 */
export function ChangesTools() {
  const { t } = useTranslation('mixing')
  const { canControl, isConnected } = useMixingConsole()
  const isPhone = useIsPhone()
  const { undo, redo } = useUndoRedoActions()
  const { data: markers = [] } = useMixLocators()
  const { take } = useSceneActions()
  const mark = useMixingMutation(async (name: string) => {
    const { id } = await saveMixLocator({ name })
    openMarker({ id, isNew: true })
  })
  if (!canControl) return null
  const history: Tool[] = [
    {
      id: 'mixing-undo',
      icon: Undo2,
      text: t('changes.undo'),
      label: undo.label,
      disabled: undo.disabled,
      onClick: undo.run,
    },
    {
      id: 'mixing-redo',
      icon: Redo2,
      text: t('changes.redo'),
      label: redo.label,
      disabled: redo.disabled,
      onClick: redo.run,
    },
  ]
  const tools: Tool[] = [
    ...(isPhone ? history : []),
    {
      id: 'mixing-changes-snapshot',
      icon: Camera,
      text: t('changes.snapshot'),
      label: t('changes.takeSnapshot'),
      disabled: !isConnected || take.isPending,
      onClick: () => take.mutate({ kind: 'snapshot', capture: true }),
    },
    {
      id: 'mixing-changes-marker',
      icon: Flag,
      text: t('changes.marker'),
      label: t('changes.addMarker'),
      disabled: mark.isPending,
      onClick: () => mark.mutate(nextMarkerName(markers, t)),
    },
  ]
  return (
    <div className="-mx-1 flex flex-wrap gap-x-1">
      {tools.map(({ id, icon: Icon, text, label, disabled, onClick }) => (
        <Button
          key={id}
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={onClick}
          aria-label={label}
          data-tooltip={label}
          data-testid={id}
          className="gap-1.5! px-2! max-md:h-11"
        >
          <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          {text}
        </Button>
      ))}
    </div>
  )
}
