import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { pathCrumbs } from '../utils/pathCrumbs'

interface FolderCrumbsProps {
  path: string
  onOpen: (path: string) => void
}

/** The folder open in the import browser, each part a step back up. */
export function FolderCrumbs({ path, onOpen }: FolderCrumbsProps) {
  const { t } = useTranslation('mixing')
  const crumbs = pathCrumbs(path)
  return (
    <nav
      aria-label={t('recordings.import.path')}
      className="flex min-w-0 flex-wrap items-center gap-0.5 text-sm"
    >
      {crumbs.map((crumb, i) => {
        const last = i === crumbs.length - 1
        return (
          <span key={crumb.path} className="flex min-w-0 items-center gap-0.5">
            {i > 0 && (
              <ChevronRight
                strokeWidth={2}
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-fg-hint"
              />
            )}
            <button
              type="button"
              aria-current={last ? 'location' : undefined}
              onClick={() => onOpen(crumb.path)}
              className={`max-w-48 truncate rounded px-1 py-0.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11 ${
                last ? 'text-fg' : 'text-fg-label hover:text-fg'
              }`}
            >
              {crumb.name}
            </button>
          </span>
        )
      })}
    </nav>
  )
}
