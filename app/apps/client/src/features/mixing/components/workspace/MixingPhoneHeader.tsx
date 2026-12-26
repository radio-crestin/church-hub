import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { MixingPhoneMenu } from './MixingPhoneMenu'
import { UndoRedoButtons } from './UndoRedoButtons'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { useUndoRedo } from '../../hooks/useUndoRedo'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { MixingPane, MixingView } from '../../types'

interface MixingPhoneHeaderProps {
  view: MixingView
  layout: PaneLayout
  onTogglePane: (pane: MixingPane, open?: boolean) => void
  /** Settings › Devices, from the mixer picker. */
  onAddMixer: () => void
  history: ReturnType<typeof useUndoRedo>
}

/**
 * The Mixer's top bar on a phone: the mixer in use under its name, tapped to
 * choose another, then undo, redo and ⋯. The views and the view's own tools
 * stay in the control bar under it.
 */
export function MixingPhoneHeader({
  view,
  layout,
  onTogglePane,
  onAddMixer,
  history,
}: MixingPhoneHeaderProps) {
  const { t } = useTranslation('mixing')
  return (
    <PageHeader
      title={t('title')}
      meta={<MixerPicker onOpenSetup={onAddMixer} />}
      actions={
        <>
          <UndoRedoButtons history={history} />
          <MixingPhoneMenu
            view={view}
            layout={layout}
            onTogglePane={onTogglePane}
          />
        </>
      }
    />
  )
}
