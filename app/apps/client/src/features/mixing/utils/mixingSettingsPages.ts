/**
 * Where each section Mixing once had in its own Settings is now, by the name
 * it has in an old address (`/mixing?view=settings&section=stage`) and in a
 * playbook's step (`settings/stage`): saved links and steps go on working.
 */
const SECTION_PAGES = {
  devices: 'devices',
  'console-setup': 'console-setup',
  stage: 'stage',
  people: 'people',
  equipment: 'equipment',
  playbooks: 'playbooks',
  safety: 'agents',
} as const

/** The page of Settings › Mixing a section named so is on, if any: `/settings/mixing/<page>`, called `settingsPages.rail.<page>`. */
export function mixingSettingsPage(section: string | undefined) {
  return section && section in SECTION_PAGES
    ? SECTION_PAGES[section as keyof typeof SECTION_PAGES]
    : undefined
}

/** Its address; Settings › Mixing itself for any other name. */
export function mixingSettingsPath(section: string | undefined) {
  const page = mixingSettingsPage(section)
  return page
    ? (`/settings/mixing/${page}` as const)
    : ('/settings/mixing' as const)
}
