import { Camera, Flag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixLocators } from '../../hooks/useMixLocators'
import { openMarker } from '../../hooks/useOpenMarker'
import { useSceneActions } from '../../hooks/useSceneActions'
import { saveMixLocator } from '../../service/mixLocators'
import { nextMarkerName } from '../../utils/nextMarkerName'

/** The Changes pane's two buttons: keep the mix as it is now (a snapshot), or flag this moment (a marker, open to write its note). Both go in the list. */
export function ChangesActions() {
  const { t } = useTranslation('mixing')
  const { canControl, isConnected } = useMixingConsole()
  const { data: markers = [] } = useMixLocators()
  const { take } = useSceneActions()
  const mark = useMixingMutation(async (name: string) => {
    const { id } = await saveMixLocator({ name })
    openMarker({ id, isNew: true })
  })
  if (!canControl) return null
  return (
    <>
      <HeaderIconButton
        label={t('changes.takeSnapshot')}
        disabled={!isConnected || take.isPending}
        onClick={() => take.mutate({ kind: 'snapshot', capture: true })}
        data-testid="mixing-changes-snapshot"
      >
        <Camera aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
      <HeaderIconButton
        label={t('changes.addMarker')}
        disabled={mark.isPending}
        onClick={() => mark.mutate(nextMarkerName(markers, t))}
        data-testid="mixing-changes-marker"
      >
        <Flag aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
    </>
  )
}
