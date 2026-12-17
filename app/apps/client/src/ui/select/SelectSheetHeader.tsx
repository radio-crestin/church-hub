import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface SelectSheetHeaderProps {
  title?: string
  onClose: () => void
}

/** The bottom sheet's top row: which field it fills, since it covers it, and a close button. */
export function SelectSheetHeader({ title, onClose }: SelectSheetHeaderProps) {
  const { t } = useTranslation('common')
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line pl-4 pr-1">
      <span className="min-w-0 flex-1 truncate text-base font-medium text-fg">
        {title}
      </span>
      <button
        type="button"
        aria-label={t('buttons.close')}
        onClick={onClose}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label outline-none hover:bg-hover hover:text-fg focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <X strokeWidth={1.5} className="h-5 w-5" />
      </button>
    </div>
  )
}
