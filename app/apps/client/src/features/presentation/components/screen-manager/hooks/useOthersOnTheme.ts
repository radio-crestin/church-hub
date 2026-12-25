import { useSlideTemplate } from '~/features/slide-templates/hooks/useSlideTemplates'
import { useScreens } from '../../../hooks'
import { sharedWith } from '../../../quick-screen-edit/utils/sharedWith'
import type { Screen } from '../../../types'

/** Who else a change to this screen's theme reaches, by name. */
export function useOthersOnTheme(screen: Screen | null | undefined): string[] {
  const { data: template } = useSlideTemplate(screen?.templateId)
  const { data: screens = [] } = useScreens()
  if (!screen || !template) return []
  return sharedWith(template, screen, screens, { kind: 'own' })
}
