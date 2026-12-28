import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PanelIconButton } from './PanelIconButton'

/** What is wrong and what to do, over the message until it is closed. */
export function ProblemOverlay({
  children,
  actions,
  onClose,
  testId,
  reason,
}: {
  children: ReactNode
  actions?: ReactNode
  onClose: () => void
  testId: string
  reason?: string
}) {
  const { t } = useTranslation('livestream')
  return (
    <div
      data-testid={testId}
      data-reason={reason}
      className="absolute inset-0 z-10 flex overflow-y-auto rounded-b-xl bg-panel px-3 py-1.5 text-sm"
    >
      <div className="my-auto flex w-full flex-wrap items-center gap-x-3 gap-y-2">
        <p
          role="alert"
          className="min-w-0 flex-1 font-medium text-fg [overflow-wrap:anywhere]"
        >
          {children}
        </p>
        {actions && (
          <div className="flex flex-wrap gap-2 @max-md:order-last @max-md:basis-full">
            {actions}
          </div>
        )}
        <PanelIconButton
          icon={X}
          label={t('errors.dismiss')}
          onClick={onClose}
        />
      </div>
    </div>
  )
}
