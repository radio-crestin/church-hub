import { addBlob, externalizePresentation } from './blobs'
import { programPreload } from './programPreload'
import type { Blobs, SharedScreenSnapshot } from './types'
import { withCloudMedia } from './withCloudMedia'
import { getScreenWithConfigs, getSlideHighlights } from '../presentation'
import type {
  PresentationState,
  ScreenWithConfigs,
} from '../presentation/types'
import { getSlideTemplate } from '../slide-templates/getSlideTemplates'

/** A snapshot and the blobs it points at (its own and the ones to preload). */
export interface SharedScreenFrame {
  snapshot: SharedScreenSnapshot
  blobs: Blobs
  /** The blobs it can't be drawn without; the others are to preload. */
  required: Set<string>
  /** The church's bucket object of each gallery file it shows, by hash. */
  mediaKeys: Map<string, string>
}

interface SnapshotInput {
  /** The shared screen's channel: its gallery files are read through it. */
  channel: string
  /** This PC's room, for direct viewers (shareRoom). */
  room: string
  screenId: number
  expiresAt: number | null
  state: PresentationState
  obsScene: string | null
  epoch: string
  seq: number
}

/**
 * The templates the screen may draw the current slide with besides its own
 * (the client's resolveTemplateId): the live OBS scene's, and on a screen
 * that follows presentations, the one what is shown carries.
 */
function otherTemplateIds(
  screen: ScreenWithConfigs,
  state: PresentationState,
  obsScene: string | null,
): number[] {
  const ids = new Set<number>()
  const sceneTemplate = obsScene ? screen.sceneTemplates?.[obsScene] : null
  if (sceneTemplate) ids.add(sceneTemplate)
  if (screen.followsPresentation) {
    const data = state.temporaryContent?.data as
      | {
          templateId?: number | null
          entries?: { templateId?: number | null }[]
        }
      | undefined
    if (data?.templateId) ids.add(data.templateId)
    for (const entry of data?.entries ?? []) {
      if (entry.templateId) ids.add(entry.templateId)
    }
  }
  ids.delete(screen.templateId)
  return [...ids]
}

/**
 * What one shared screen shows now, as a snapshot whose large parts are
 * blobs: the screen with its settings, the templates it may switch to, the
 * presentation state (its slides, verses and entries apart), and while a
 * program runs, its other items to preload. Gallery files are read through
 * the relay (withCloudMedia). Null once the screen is gone.
 */
export async function buildSnapshot(
  input: SnapshotInput,
): Promise<SharedScreenFrame | null> {
  const ownScreen = getScreenWithConfigs(input.screenId)
  if (!ownScreen) return null
  const templates = otherTemplateIds(ownScreen, input.state, input.obsScene)
    .map(getSlideTemplate)
    .filter((template) => template !== null)
    // The client's template carries who draws with it: nobody's business here.
    .map((template) => ({ ...template, usage: [] }))
  const ownQr = input.state.shareQr?.[input.screenId]
  const presentation = {
    ...input.state,
    slideHighlights: getSlideHighlights(),
    // Its own QR code only: another screen's link is not this one's to send.
    shareQr: ownQr ? { [input.screenId]: ownQr } : {},
  }
  const {
    value,
    preload: media,
    keys: mediaKeys,
  } = await withCloudMedia(
    { screen: ownScreen, templates, presentation },
    input.channel,
  )

  const blobs: Blobs = new Map()
  const snapshot: SharedScreenSnapshot = {
    v: 1,
    epoch: input.epoch,
    seq: input.seq,
    expiresAt: input.expiresAt,
    screen: addBlob(blobs, value.screen),
    templates: Object.fromEntries(
      value.templates.map((template) => [
        String(template.id),
        addBlob(blobs, template),
      ]),
    ),
    presentation: externalizePresentation(value.presentation, blobs),
    obsScene: input.obsScene,
    preload: [],
    media,
    room: input.room,
  }
  const required = new Set(blobs.keys())
  snapshot.preload = programPreload(input.state, blobs).filter(
    (hash) => !required.has(hash),
  )
  return { snapshot, blobs, required, mediaKeys }
}
