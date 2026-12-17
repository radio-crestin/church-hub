import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SectionHeader } from '~/ui/page'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLocks } from '../../hooks/useMixLocks'
import { ChangeLog } from '../changes/ChangeLog'
import { LocksSection } from '../changes/LocksSection'

/**
 * Changes: the service's changes over time, whoever made them, with Undo,
 * and what the operator holds by hand. Lanes per source, recordings and
 * snapshots come with this view's own work.
 */
export function TimelineView() {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const locks = useMixLocks(true)

  return (
    <section
      aria-label={t('views.changes')}
      className="flex w-full max-w-4xl flex-col gap-3 rounded-xl border border-line bg-panel p-4 sm:p-5 lg:overflow-y-auto scrollbar-thin"
    >
      <SectionHeader
        icon={History}
        title={t('views.changes')}
        description={t('changes.viewHint')}
      />
      <LocksSection locks={locks.data ?? []} mix={mix} canResume={canControl} />
      <ChangeLog empty={t('changes.empty')} testId="mixing-changes" withNotes />
    </section>
  )
}
