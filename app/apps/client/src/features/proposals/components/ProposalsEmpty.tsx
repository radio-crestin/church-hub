import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** A proposals list with nothing in it, and what will appear there. */
export function ProposalsEmpty({ hint }: { hint: string }) {
  const { t } = useTranslation('proposals')
  return (
    <div className="px-4 py-6 text-center" data-testid="proposals-empty">
      <Inbox
        className="mx-auto mb-2 h-6 w-6 text-fg-hint"
        strokeWidth={1.5}
        aria-hidden
      />
      <p className="text-sm text-fg-label">{t('panel.empty')}</p>
      <p className="mt-1 text-xs text-fg-hint">{hint}</p>
    </div>
  )
}
