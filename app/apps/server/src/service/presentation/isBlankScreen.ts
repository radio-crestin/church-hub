import type { TemporaryContent } from './types'

/**
 * Whether a presentation's blank screen is up: a scene without a name. Every
 * version of the app, and the hub, shows a scene as an empty slide, so a
 * device on an older version shows nothing too.
 */
export const isBlankScreen = (
  content: TemporaryContent | null | undefined,
): boolean => content?.type === 'scene' && content.data.obsSceneName === ''
