import { Settings2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsNavItem, SettingsRailGroup } from '~/features/settings'
import {
  SETUP_GROUPS,
  SETUP_SECTIONS,
  type SetupSection,
} from './setupSections'

/**
 * The Settings view's rail, in the app Settings' look: its sections by group, then the way to
 * Mixing's settings (Settings › Mixing).
 */
export function SetupNav({ value }: { value: SetupSection | undefined }) {
  const { t } = useTranslation('mixing')
  return (
    <nav aria-label={t('setup.sections.label')} className="space-y-3 pt-1">
      {SETUP_GROUPS.map((group) => (
        <SettingsRailGroup key={group} label={t(`setup.groups.${group}`)}>
          {SETUP_SECTIONS.filter((entry) => entry.group === group).map(
            ({ key, icon }) => (
              <SettingsNavItem
                key={key}
                icon={icon}
                label={t(`setup.sections.${key}`)}
                to="/mixing"
                search={{ view: 'settings', section: key }}
                active={key === value}
                testId={`mixing-setup-section-${key}`}
              />
            ),
          )}
        </SettingsRailGroup>
      ))}
      <SettingsRailGroup label={t('setup.groups.settings')}>
        <SettingsNavItem
          icon={Settings2}
          label={t('setup.settingsLink')}
          to="/settings/mixing"
          testId="mixing-setup-settings-link"
        />
      </SettingsRailGroup>
    </nav>
  )
}
