import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EFFECT_DRAG_TYPE } from '../constants'

interface ChainDropZoneProps {
  slotName: string
  /** The chain is full (8 effects). */
  full: boolean
  onDropEffect: (effect: string) => void
  /** Opens the effects browser for this slot (a sheet on a phone). */
  onBrowse: () => void
  testId: string
}

/** The end of a chain: drop an effect from the browser here, or tap to choose one. */
export function ChainDropZone({
  slotName,
  full,
  onDropEffect,
  onBrowse,
  testId,
}: ChainDropZoneProps) {
  const { t } = useTranslation('mixing')
  const [over, setOver] = useState(false)
  if (full) return null
  return (
    <button
      type="button"
      onClick={onBrowse}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(EFFECT_DRAG_TYPE)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        const effect = event.dataTransfer.getData(EFFECT_DRAG_TYPE)
        if (effect) onDropEffect(effect)
      }}
      aria-label={t('hostFx.chain.addTo', { name: slotName })}
      data-testid={testId}
      className={`flex min-h-24 min-w-40 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed px-4 text-sm text-fg-hint hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-sm:min-h-11 max-sm:w-full ${
        over ? 'border-focus bg-hover text-fg' : 'border-line-strong'
      }`}
    >
      <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
      {t('hostFx.chain.drop')}
    </button>
  )
}
