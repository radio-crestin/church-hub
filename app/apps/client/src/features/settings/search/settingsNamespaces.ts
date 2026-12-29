import type { SettingsNavGroupDef } from '../registry'

const namespaceOf = (key: string) => key.split(':')[0]

/** The translation files the settings' names and search words are in, `settings` first. */
export function settingsNamespaces(groups: SettingsNavGroupDef[]): string[] {
  const keys = groups
    .flatMap((group) => group.items)
    .flatMap((item) => [
      ...[item, ...(item.subpages ?? [])].flatMap(
        (page) => page.settings ?? [],
      ),
      ...(item.subpages ?? []).map((subpage) => subpage.labelKey),
    ])
    .flatMap((key) =>
      typeof key === 'string' ? [key] : [key.labelKey, key.searchWordsKey],
    )
  return [...new Set(['settings', ...keys.map(namespaceOf)])]
}
