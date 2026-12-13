import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { Button, HeaderIconButton } from '~/ui/button'
import { ChangeGroupItem } from './ChangeGroupItem'
import { LocksSection } from './LocksSection'
import { useMixChanges } from '../../hooks/useMixChanges'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLocks } from '../../hooks/useMixLocks'
import { groupChanges } from '../../utils/groupChanges'

interface ChangesDrawerProps {
  onClose: () => void
}

/**
 * Every change to the mixer, newest first, whoever made it, each with Undo,
 * and what the operator holds by hand with Resume. A column beside the tabs
 * on a wide screen; a sheet over them on a narrower one.
 */
export function ChangesDrawer({ onClose }: ChangesDrawerProps) {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const changes = useMixChanges(true)
  const locks = useMixLocks(true)
  const isWide = useMediaQuery('(min-width: 1024px)')
  // Over the tabs, Escape closes it; beside them the page keeps its Escape.
  useCloseOnEscape(!isWide, onClose)
  const groups = groupChanges(
    changes.data?.pages.flatMap((page) => page.changes) ?? [],
  )

  return (
    <aside
      id="mixing-changes"
      aria-labelledby="mixing-changes-title"
      data-testid="mixing-changes"
      className="flex min-h-0 flex-col rounded-xl border border-line bg-panel lg:w-80 lg:shrink-0 max-lg:fixed max-lg:inset-y-2 max-lg:right-2 max-lg:z-40 max-lg:w-[min(22rem,calc(100vw-1rem))] max-lg:shadow-popover"
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line pl-3 pr-2">
        <h2
          id="mixing-changes-title"
          className="flex-1 text-base font-semibold text-fg"
        >
          {t('changes.title')}
        </h2>
        <HeaderIconButton label={t('changes.close')} onClick={onClose}>
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 scrollbar-thin">
        <LocksSection
          locks={locks.data ?? []}
          mix={mix}
          canResume={canControl}
        />
        {groups.length === 0 ? (
          <p
            data-testid="mixing-changes-empty"
            className="px-1 text-sm text-fg-hint"
          >
            {changes.isLoading ? t('changes.loading') : t('changes.empty')}
          </p>
        ) : (
          <ul aria-label={t('changes.title')}>
            {groups.map((group) => (
              <ChangeGroupItem
                key={`${group.groupId}-${group.changes[0]?.id}`}
                group={group}
                mix={mix}
                canUndo={canControl}
              />
            ))}
          </ul>
        )}
        {changes.hasNextPage && (
          <Button
            variant="secondary"
            size="sm"
            disabled={changes.isFetchingNextPage}
            onClick={() => changes.fetchNextPage()}
          >
            {t('changes.older')}
          </Button>
        )}
      </div>
    </aside>
  )
}
