import type { LucideIcon } from 'lucide-react'

import { EmptyState } from '~/ui/page'

interface LaterViewProps {
  icon: LucideIcon
  title: string
  hint: string
  testId: string
}

/** A view whose content comes with a later task: what it will hold. */
export function LaterView({ icon, title, hint, testId }: LaterViewProps) {
  return (
    <div data-testid={testId} className="mx-auto w-full max-w-xl pt-8">
      <EmptyState icon={icon} title={title} hint={hint} />
    </div>
  )
}
