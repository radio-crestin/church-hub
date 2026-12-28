import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixingConsole } from '../../../hooks/useMixingConsole'

/** In the mixer's selector, above Add mixer: one more virtual mixer, for who may set mixers up. */
export function NewVirtualMixerRow({ onPicked }: { onPicked: () => void }) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  if (!canSetup) return null
  return (
    <button
      type="button"
      onClick={onPicked}
      data-testid="mixer-picker-new-virtual"
      className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
    >
      <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      {t('virtual.new.title')}
    </button>
  )
}
