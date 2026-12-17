import { useTranslation } from 'react-i18next'

import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLocks } from '../../hooks/useMixLocks'
import { ChangeLog } from '../changes/ChangeLog'
import { LocksSection } from '../changes/LocksSection'

/**
 * The service's changes over time, whoever made them, with Undo, and what the
 * operator holds by hand. Lanes per source, recordings and snapshots come
 * with the Timeline's own task.
 */
export function TimelineView() {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const locks = useMixLocks(true)

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-xl border border-line bg-panel p-3">
      <p className="text-sm text-fg-hint">{t('timeline.hint')}</p>
      <LocksSection locks={locks.data ?? []} mix={mix} canResume={canControl} />
      <ChangeLog empty={t('changes.empty')} testId="mixing-changes" />
    </div>
  )
}
