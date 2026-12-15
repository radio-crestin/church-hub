import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { HeaderIconButton } from '~/ui/button'

interface InspectorPanelProps {
  title: string
  /** The edited scene or song, so the target is never in doubt. */
  subtitle: string
  actions?: ReactNode
  onClose: () => void
  testId: string
  children: ReactNode
}

/**
 * The inspector's frame: a column beside the strips on a wide screen, a
 * full-height sheet on a phone, with the scene and what is edited on top.
 */
export function InspectorPanel({
  title,
  subtitle,
  actions,
  onClose,
  testId,
  children,
}: InspectorPanelProps) {
  const { t } = useTranslation('mixing')
  const isWide = useMediaQuery('(min-width: 1024px)')
  useCloseOnEscape(!isWide, onClose)

  return (
    <aside
      aria-labelledby={`${testId}-title`}
      data-testid={testId}
      className="flex min-h-0 flex-col border-line bg-panel lg:w-96 lg:shrink-0 lg:rounded-xl lg:border max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:pb-[env(safe-area-inset-bottom)] max-lg:pt-[env(safe-area-inset-top)]"
    >
      <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line py-2 pl-4 pr-2">
        <div className="min-w-0 flex-1">
          <h2
            id={`${testId}-title`}
            className="truncate text-base font-semibold text-fg"
          >
            {title}
          </h2>
          <p className="truncate text-xs text-fg-hint">{subtitle}</p>
        </div>
        {actions}
        <HeaderIconButton
          label={t('inspector.close')}
          onClick={onClose}
          data-testid={`${testId}-close`}
        >
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3 scrollbar-thin">
        {children}
      </div>
    </aside>
  )
}
