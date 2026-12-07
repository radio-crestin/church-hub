import {
  DatabaseBackup,
  Globe,
  type LucideIcon,
  MonitorSmartphone,
  RotateCcw,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  CLOUD_BACKUP_RETENTION_DAYS,
  FREE_CLOUD_BACKUP_GB,
} from '~/features/backup'

const BENEFITS: { key: string; icon: LucideIcon }[] = [
  { key: 'devices', icon: MonitorSmartphone },
  { key: 'backups', icon: DatabaseBackup },
  { key: 'alwaysOn', icon: Globe },
  { key: 'newComputer', icon: RotateCcw },
]

/** What Church Hub Cloud gives a church, one line each. */
export function CloudBenefits() {
  const { t } = useTranslation('settings')

  return (
    <div data-testid="cloud-benefits">
      <h3 className="text-sm font-medium text-fg">
        {t('sections.churchHubCloud.benefits.title')}
      </h3>
      <ul className="mt-2 space-y-2">
        {BENEFITS.map(({ key, icon: Icon }) => (
          <li key={key} className="flex items-start gap-3 text-sm text-fg-body">
            <Icon
              strokeWidth={1.5}
              className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
            />
            {t(`sections.churchHubCloud.benefits.${key}`, {
              size: FREE_CLOUD_BACKUP_GB,
              days: CLOUD_BACKUP_RETENTION_DAYS,
            })}
          </li>
        ))}
      </ul>
    </div>
  )
}
