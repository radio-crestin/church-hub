import type { TFunction } from 'i18next'

import type { SyncEntityType } from '../service'

/**
 * A synced change's title as the operator reads it: a setting is listed by
 * its key (`sidebar_configuration`), so it gets its name instead.
 */
export function syncedTitle(
  entityType: SyncEntityType,
  title: string,
  t: TFunction<'settings'>,
): string {
  if (entityType !== 'setting') return title
  return t(`sections.sync.changes.settingName.${title}`, {
    defaultValue: title,
  })
}
