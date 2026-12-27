import { useTranslation } from 'react-i18next'

import { RunsList } from './RunsList'

/** "What they did", beside the list on a wide window, in a tab of its own on a narrow one. */
export function History({ className }: { className?: string }) {
  const { t } = useTranslation('automations')
  return (
    <aside
      aria-label={t('did.title')}
      data-testid="automation-runs"
      className={`flex min-h-0 flex-col rounded-xl border border-line bg-panel ${className ?? ''}`}
    >
      <h2 className="border-b border-line px-4 py-2.5 text-[15px] font-semibold text-fg max-lg:hidden">
        {t('did.title')}
      </h2>
      <div className="min-h-0 overflow-y-auto px-4 scrollbar-thin">
        <RunsList />
      </div>
    </aside>
  )
}
