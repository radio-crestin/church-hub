import { ChevronRight } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface SettingsSectionProps {
  id: string
  title: string
  /** How many of its settings the edited scene changes. */
  changed: number
  defaultOpen?: boolean
  children: (isOpen: boolean) => ReactNode
}

/** A collapsible group of settings (EQ, Compressor, Sends…), its count of changes shown while closed. */
export function SettingsSection({
  id,
  title,
  changed,
  defaultOpen = false,
  children,
}: SettingsSectionProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(defaultOpen)
  return (
    <section
      data-testid={`mixing-section-${id}`}
      className="border-b border-line last:border-b-0"
    >
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          data-testid={`mixing-section-${id}-toggle`}
          className="flex h-11 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-medium text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          <ChevronRight
            aria-hidden
            strokeWidth={1.75}
            className={`h-3.5 w-3.5 shrink-0 text-fg-label transition-transform ${isOpen ? 'rotate-90' : ''}`}
          />
          <span className="flex-1">{title}</span>
          {changed > 0 && (
            <span className="text-xs font-normal text-fg-hint">
              {t('scenes.changedCount', { count: changed })}
            </span>
          )}
        </button>
      </h3>
      {isOpen && <div className="pb-2 pl-6">{children(isOpen)}</div>}
    </section>
  )
}
