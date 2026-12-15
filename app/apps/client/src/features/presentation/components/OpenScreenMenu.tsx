import { Maximize, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { isMobile, isTauri } from '~/config'
import { ActionMenu } from '~/ui/menu/ActionMenu'
import { useCanViewScreens } from '../hooks/useCanViewScreens'
import { useOpenScreenHere } from '../hooks/useOpenScreenHere'
import { useScreens } from '../hooks/useScreens'

/**
 * Opens any of the church's screens full screen on this phone, tablet or
 * browser (a stage monitor on a tablet by the stage). Not in the desktop
 * app, whose screens open as their own windows.
 */
export function OpenScreenMenu() {
  const { t } = useTranslation('presentation')
  const { canView } = useCanViewScreens()
  const { data: screens } = useScreens()
  const openScreenHere = useOpenScreenHere()

  const isDesktopApp = isTauri() && !isMobile()
  if (!canView || isDesktopApp || !screens) return null

  return (
    <ActionMenu
      icon={Maximize}
      label={t('openScreen.label')}
      testId="open-screen-menu"
      items={screens.map((screen) => ({
        id: String(screen.id),
        label: screen.name,
        description: t(`screens.screenTypes.${screen.type}`),
        icon: <Monitor size={16} strokeWidth={1.5} />,
        onSelect: () => openScreenHere(screen.id),
        testId: `open-screen-${screen.id}`,
      }))}
    />
  )
}
