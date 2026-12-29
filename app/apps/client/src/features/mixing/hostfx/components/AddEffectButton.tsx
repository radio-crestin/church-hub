import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface AddEffectButtonProps {
  slotName: string
  onClick: () => void
  testId: string
}

/** The end of a chain: choose an effect to add there. */
export function AddEffectButton({
  slotName,
  onClick,
  testId,
}: AddEffectButtonProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('hostFx.chain.addTo', { name: slotName })}
      data-testid={testId}
      className="flex min-h-24 min-w-40 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-4 text-sm text-fg-hint hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-sm:min-h-11 max-sm:w-full"
    >
      <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
      {t('hostFx.chain.add')}
    </button>
  )
}
