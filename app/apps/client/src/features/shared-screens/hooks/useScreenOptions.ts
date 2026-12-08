import { useTranslation } from 'react-i18next'

import { useScreens } from '~/features/presentation/hooks/useScreens'

/** Every screen to share, each named with its type ("Main · Primary / Audience"). */
export function useScreenOptions() {
  const { t } = useTranslation('settings')
  const { data: screens = [] } = useScreens()
  return screens.map((screen) => ({
    value: String(screen.id),
    label: t('sections.screens.share.screenOption', {
      name: screen.name,
      type: t(`presentation:screens.screenTypes.${screen.type}`),
    }),
  }))
}
