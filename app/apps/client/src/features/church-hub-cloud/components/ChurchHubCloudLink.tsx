import { Link } from '@tanstack/react-router'
import { ChevronRight, Cloud } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Points Settings › Backup to cloud backups, on the Church Hub Cloud page. */
export function ChurchHubCloudLink() {
  const { t } = useTranslation('settings')

  return (
    <Link
      to="/settings/cloud"
      className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-panel p-4 transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      data-testid="backup-cloud-link"
    >
      <Cloud strokeWidth={1.5} className="h-5 w-5 shrink-0 text-fg-label" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">
          {t('sections.backup.cloudLink.title')}
        </span>
        <span className="mt-0.5 block text-xs text-fg-hint">
          {t('sections.backup.cloudLink.description')}
        </span>
      </span>
      <ChevronRight
        strokeWidth={1.5}
        className="h-4 w-4 shrink-0 text-fg-label"
      />
    </Link>
  )
}
