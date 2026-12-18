import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { HeaderIconButton } from '~/ui/button'

interface InlinePanelProps {
  title: string
  onClose: () => void
  children: ReactNode
  testId: string
}

/**
 * Record and Settings: a panel that opens under the header, not a modal
 * (docs/design/mixing.md); on a phone a bottom sheet, closed with Escape or a tap
 * outside. Import is the one modal (RecordingsDialog).
 */
export function InlinePanel({
  title,
  onClose,
  children,
  testId,
}: InlinePanelProps) {
  const { t } = useTranslation('mixing')
  const isPhone = useMediaQuery('(max-width: 767px)')
  useCloseOnEscape(true, onClose)

  return (
    <>
      {isPhone && (
        <button
          type="button"
          aria-label={t('recordings.close', { panel: title })}
          onClick={onClose}
          className="fixed inset-0 z-30 cursor-default bg-app/60"
        />
      )}
      <section
        aria-label={title}
        data-testid={testId}
        className="flex min-h-0 w-full max-w-3xl shrink-0 flex-col rounded-xl border border-line bg-panel max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:max-h-[85dvh] max-md:max-w-none max-md:rounded-b-none max-md:shadow-popover"
      >
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line pl-4 pr-1.5 max-md:h-12">
          <h2 className="min-w-0 flex-1 truncate text-base font-medium text-fg">
            {title}
          </h2>
          <HeaderIconButton
            label={t('recordings.close', { panel: title })}
            onClick={onClose}
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 scrollbar-thin max-md:pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </section>
    </>
  )
}
