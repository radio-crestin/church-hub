import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useAddMixer } from '../hooks/useAddMixer'

/** Beside the mixer's selector, for who may set mixers up. */
export function AddMixerButton() {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const addMixer = useAddMixer()
  if (!canSetup) return null
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={addMixer}
      data-testid="mixing-add-mixer"
      className="shrink-0 max-md:h-11"
    >
      <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      {t('mixers.add')}
    </Button>
  )
}
