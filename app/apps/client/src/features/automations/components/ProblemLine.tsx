import { TriangleAlert } from 'lucide-react'

import { plain } from '../utils/bold'

/** What is wrong with an automation: a warning, as it still works as far as it can. */
export function ProblemLine({ text }: { text: string }) {
  return (
    <span
      data-testid="automation-problem"
      className="mt-1 flex items-start gap-1.5 text-xs font-medium text-warning"
    >
      <TriangleAlert
        aria-hidden
        strokeWidth={1.5}
        className="mt-px h-3.5 w-3.5 shrink-0"
      />
      {plain(text)}
    </span>
  )
}
