import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionHeader } from '~/ui/page'

interface PlaceShellProps {
  icon: LucideIcon
  /** None where the page around it already names it. */
  title?: ReactNode
  description?: string
  /** What the place will hold, one line each. */
  items: string[]
  testId: string
}

/** A place in Mixing whose tools aren't here yet: what it is for, and what it will hold. */
export function PlaceShell({
  icon,
  title,
  description,
  items,
  testId,
}: PlaceShellProps) {
  const { t } = useTranslation('mixing')
  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-line bg-panel p-4 sm:p-5"
    >
      {title && (
        <SectionHeader icon={icon} title={title} description={description} />
      )}
      <p className="mb-2 text-xs font-medium text-fg-label">
        {t('places.holds')}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li
            key={item}
            className="rounded-lg bg-field px-3 py-2.5 text-sm text-fg-body"
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}
