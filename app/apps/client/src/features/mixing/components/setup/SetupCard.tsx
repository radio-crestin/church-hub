import type { ReactNode } from 'react'

import { SectionHeader } from '~/ui/page'

interface SetupCardProps {
  title: string
  description?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  testId?: string
}

/** One part of Setup: a panel with its title row. */
export function SetupCard({
  title,
  description,
  actions,
  children,
  testId,
}: SetupCardProps) {
  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-line bg-panel p-4 sm:p-5"
    >
      <SectionHeader
        title={title}
        description={description}
        actions={actions}
      />
      {children}
    </section>
  )
}
