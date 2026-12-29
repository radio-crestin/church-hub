import { streamView } from './streamView'
import {
  getAllScreens,
  getPresentationState,
  getScreenWithConfigs,
  type PresentationState,
  type ScreenWithConfigs,
} from '../presentation'
import { getSlideTemplates } from '../slide-templates/getSlideTemplates'

/**
 * The livestream screens, the only ones OBS may draw with no encryption: what
 * they show goes on the stream for everyone (docs/direct-link.md).
 */
export function listStreamScreens(): ScreenWithConfigs[] {
  return getAllScreens()
    .filter(({ type }) => type === 'livestream')
    .map(({ id }) => getScreenWithConfigs(id))
    .filter((screen): screen is ScreenWithConfigs => screen !== null)
}

/** Whether a livestream screen shows the next slide beside the one up now. */
export const streamShowsNext = (screens = listStreamScreens()) =>
  screens.some((screen) => screen.nextSlideConfig?.enabled)

/** What the livestream shows now. */
export function readStreamView(
  state: PresentationState = getPresentationState(),
): PresentationState {
  const screens = listStreamScreens()
  return streamView(state, {
    screenIds: screens.map(({ id }) => id),
    showsNext: streamShowsNext(screens),
  })
}

/** Whether a gallery file is drawn on the livestream: its words, its look or a slide template. */
export function isOnStream(mediaId: string): boolean {
  return JSON.stringify([
    readStreamView(),
    listStreamScreens(),
    getSlideTemplates(),
  ]).includes(mediaId)
}
