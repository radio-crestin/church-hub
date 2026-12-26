import { type ReactNode, useRef } from 'react'

import { PageHeader } from '~/ui/page'
import { useActiveSection } from '../hooks/useActiveSection'

interface SettingsSubpageProps {
  title: string
  /** A line under the title saying what the page holds. */
  description?: string
  /** Small facts after the title (under it on a phone). */
  meta?: ReactNode
  /** Buttons on the right of the title. */
  actions?: ReactNode
  /** Buttons on the description's line, which is cut to leave them room. */
  descriptionActions?: ReactNode
  /** A bar kept at the bottom of the pane (e.g. Save). */
  footer?: ReactNode
  /** Its sections; the one in view is highlighted. */
  children: ReactNode
  testId?: string
}

/**
 * A page below a settings item (see `SettingsSubpageDef`): its title, its
 * sections one under the other, and a bar at the bottom. The link back to
 * the page above it is `SettingsLayout`'s. Content marked `data-fills-page`
 * (an empty state, a list with nothing in it) gets the rest of the page.
 */
export function SettingsSubpage({
  title,
  description,
  meta,
  actions,
  descriptionActions,
  footer,
  children,
  testId,
}: SettingsSubpageProps) {
  const content = useRef<HTMLDivElement>(null)
  useActiveSection(content)

  return (
    <div data-testid={testId} className="flex flex-1 flex-col gap-4">
      <PageHeader
        title={title}
        description={description}
        meta={meta}
        actions={actions}
        descriptionActions={descriptionActions}
      />
      <div
        ref={content}
        className="flex flex-col gap-4 has-[>[data-fills-page]]:flex-1"
      >
        {children}
      </div>
      {footer && (
        <div className="sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-3 border-t border-line bg-panel px-4 py-3 md:-mx-6 md:-mb-6 md:px-6">
          {footer}
        </div>
      )}
    </div>
  )
}
