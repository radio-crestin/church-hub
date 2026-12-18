import { FileText, Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { AgentPage } from '../../types'

interface PageRowProps {
  page: AgentPage
  onOpen: (id: string) => void
}

/** One page in the list: its title, who made it and when, live or failing. */
export function PageRow({ page, onOpen }: PageRowProps) {
  const { t } = useTranslation('mixing')
  const isLive = !!page.live && !page.live.stoppedAt
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(page.id)}
        data-testid={`mixing-page-row-${page.id}`}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        {isLive ? (
          <Radio
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 shrink-0 text-fg-label"
          />
        ) : (
          <FileText
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 shrink-0 text-fg-label"
          />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm text-fg">{page.title}</span>
          <span className="truncate text-xs text-fg-hint">
            {[
              page.author.agent ?? t('agents.pages.you'),
              new Date(page.updatedAt).toLocaleString(),
              isLive && t('agents.pages.live'),
              page.errors.length > 0 && t('agents.pages.failing'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      </button>
    </li>
  )
}
