import { streamView } from './streamView'
import { obsConnection } from '../livestream/obs/websocket-client'
import {
  getAllScreens,
  getPresentationState,
  getScreenWithConfigs,
  type PresentationState,
  type ScreenWithConfigs,
} from '../presentation'
import { getSlideTemplate } from '../slide-templates/getSlideTemplates'
import type { SlideTemplate } from '../slide-templates/types'

/** A screen as it draws now: of the OBS scenes with a look of their own, the one that is on. */
function asDrawnNow(screen: ScreenWithConfigs): ScreenWithConfigs {
  const scene = obsConnection.getCurrentScene()
  const template = scene ? screen.sceneTemplates[scene] : undefined
  return {
    ...screen,
    sceneTemplates: scene && template ? { [scene]: template } : {},
  }
}

/**
 * The livestream screens, the only ones OBS may draw with no encryption: what
 * they show goes on the stream for everyone (docs/direct-link.md).
 */
export function listStreamScreens(): ScreenWithConfigs[] {
  return getAllScreens()
    .filter(({ type }) => type === 'livestream')
    .map(({ id }) => getScreenWithConfigs(id))
    .filter((screen): screen is ScreenWithConfigs => screen !== null)
    .map(asDrawnNow)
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

/** The templates the livestream is drawn with now: its screens', and what is shown brings. */
function streamTemplateIds(): Set<number> {
  const ids = listStreamScreens().flatMap((screen) => [
    screen.templateId,
    ...Object.values(screen.sceneTemplates),
  ])
  const shown = JSON.stringify(readStreamView().temporaryContent)
  for (const [, id] of shown.matchAll(/"templateId":(\d+)/g)) {
    ids.push(Number(id))
  }
  return new Set(ids)
}

/** Whether the livestream is drawn with this template now. */
export const isStreamTemplate = (id: number): boolean =>
  streamTemplateIds().has(id)

/** A template the livestream is drawn with, without its name; null for any other. */
export function getStreamTemplate(id: number): SlideTemplate | null {
  if (!isStreamTemplate(id)) return null
  const template = getSlideTemplate(id)
  return template && { ...template, name: '', scheduleId: null }
}

/** Whether a gallery file is drawn on the livestream: what is shown, or its look. */
export function isOnStream(mediaId: string): boolean {
  return JSON.stringify([
    readStreamView(),
    listStreamScreens(),
    [...streamTemplateIds()].map(getSlideTemplate),
  ]).includes(JSON.stringify(mediaId).slice(1, -1))
}
