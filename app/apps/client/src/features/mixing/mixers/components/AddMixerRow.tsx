import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useAddMixer } from '../hooks/useAddMixer'

/** Last in the mixer's selector, for who may set mixers up. */
export function AddMixerRow({ onOpened }: { onOpened: () => void }) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const addMixer = useAddMixer()
  if (!canSetup) return null
  return (
    <button
      type="button"
      onClick={() => {
        addMixer()
        onOpened()
      }}
      data-testid="mixing-add-mixer"
      className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
    >
      <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      {t('mixers.add')}
    </button>
  )
}
