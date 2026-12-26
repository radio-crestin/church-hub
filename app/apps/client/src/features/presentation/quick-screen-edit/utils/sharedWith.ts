import type { SlideTemplateWithUsage } from '~/features/slide-templates/types'
import type { Screen } from '../../types'
import type { ThemeSource } from '../types'

const drawsWith = (screen: Screen, templateId: number) =>
  screen.templateId === templateId ||
  Object.values(screen.sceneTemplates).includes(templateId)

/**
 * Who else a change to this theme reaches, by name: the other screens on it,
 * those that follow the presentation when it chose the theme, and the
 * presentations drawn with it. A built-in theme is copied on saving, so only
 * what the copy is for changes.
 */
export function sharedWith(
  { id: templateId, usage, bundledKey }: SlideTemplateWithUsage,
  screen: Pick<Screen, 'id'>,
  screens: Screen[],
  source: ThemeSource,
): string[] {
  const following =
    source.kind === 'content'
      ? screens.filter(({ followsPresentation }) => followsPresentation)
      : []
  const drawing = bundledKey
    ? []
    : screens.filter((other) => drawsWith(other, templateId))
  const otherScreens = [...following, ...drawing].filter(
    ({ id }) => id !== screen.id,
  )
  const presentations = bundledKey ? [] : usage.presentations
  return [
    ...new Set([
      ...otherScreens.map(({ name }) => name),
      ...presentations.map(({ title }) => title),
    ]),
  ]
}
