import type { MovingBackgroundState } from '../../../../../../server/src/service/slide-templates/theme-backgrounds/types'

/**
 * `service/slide-templates/theme-backgrounds/movingBackgroundDownloads.ts`
 * in the browser build: the web app plays the moving backgrounds from the
 * hub (serveThemeBackground.ts), so there is nothing to download.
 */
export const getMovingBackgroundStates = (): MovingBackgroundState[] => []

export const downloadMovingBackground = async (): Promise<null> => null
