import { resolveTemplateId } from '~/features/slide-templates/hooks/useTemplatedScreen'
import type { ScreenWithConfigs, TemporaryContent } from '../../types'
import { shownTemplateId } from '../../utils/shownTemplateId'
import type { ThemeSource } from '../types'

/** Which theme the screen draws the content with, and who chose it. */
export function themeSourceOf(
  screen: ScreenWithConfigs,
  obsSceneName: string | null | undefined,
  content: TemporaryContent | null | undefined,
): ThemeSource {
  const contentTemplateId = shownTemplateId(content)
  const templateId = resolveTemplateId(screen, obsSceneName, contentTemplateId)
  if (!templateId) return { kind: 'own' }
  if (content && screen.followsPresentation && contentTemplateId) {
    return { kind: 'content', templateId, content }
  }
  return { kind: 'scene', templateId, obsSceneName: obsSceneName as string }
}
