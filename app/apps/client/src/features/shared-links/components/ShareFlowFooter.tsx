import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { useLinkCount } from '../hooks/useLinkCount'

interface ShareFlowFooterProps {
  /** A link was just made. */
  made: boolean
  /** On the first step, choosing what to share. */
  showsKinds: boolean
  onAnother: () => void
  onShowAllLinks?: () => void
  onDone?: () => void
}

/** "All links", and once a link is made, "Another link" and "Done". */
export function ShareFlowFooter({
  made,
  showsKinds,
  onAnother,
  onShowAllLinks,
  onDone,
}: ShareFlowFooterProps) {
  const { t } = useTranslation('settings')
  const count = useLinkCount()
  const showsAll = onShowAllLinks && (made || showsKinds)
  if (!made && !showsAll) return null

  return (
    <footer className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
      {showsAll && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onShowAllLinks}
          data-testid="share-all-links"
          className="-ml-2"
        >
          {count > 0
            ? t('sections.sharing.allLinksCount', { count })
            : t('sections.sharing.allLinks')}
          <ArrowRight size={14} strokeWidth={1.75} />
        </Button>
      )}
      {made && (
        <div className="ml-auto flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onAnother}
            data-testid="share-another"
          >
            {t('sections.sharing.another')}
          </Button>
          {onDone && (
            <Button size="sm" onClick={onDone} data-testid="share-done">
              {t('sections.sharing.done')}
            </Button>
          )}
        </div>
      )}
    </footer>
  )
}
