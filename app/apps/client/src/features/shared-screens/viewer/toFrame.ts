import type {
  PresentationState,
  ScreenWithConfigs,
} from '~/features/presentation/types'
import type { SlideTemplateWithUsage } from '~/features/slide-templates/types'
import type { BlobStore } from './blobStore'
import type { BlobRef, SharedScreenSnapshot } from '../types'

/** What the viewer draws: a snapshot with its blobs put back in. */
export interface ViewerFrame {
  screen: ScreenWithConfigs
  templates: SlideTemplateWithUsage[]
  presentation: PresentationState
  obsScene: string | null
}

const isBlobRef = (value: unknown): value is BlobRef =>
  typeof (value as BlobRef | null)?.$blob === 'string'

/**
 * The snapshot drawable: its screen, templates and presentation's large
 * parts read from the blobs (held, cached, or fetched by hash).
 */
export async function toFrame(
  snapshot: SharedScreenSnapshot,
  blobs: BlobStore,
): Promise<ViewerFrame> {
  const read = async <T>(hash: string): Promise<T> =>
    JSON.parse(await blobs.get(hash)) as T
  const content = snapshot.presentation.temporaryContent
  const data = content
    ? Object.fromEntries(
        await Promise.all(
          Object.entries(content.data).map(async ([key, value]) => [
            key,
            isBlobRef(value) ? await read(value.$blob) : value,
          ]),
        ),
      )
    : null
  const [screen, templates] = await Promise.all([
    read<ScreenWithConfigs>(snapshot.screen),
    Promise.all(
      Object.values(snapshot.templates).map((hash) =>
        read<SlideTemplateWithUsage>(hash),
      ),
    ),
  ])
  const presentation = {
    ...snapshot.presentation,
    temporaryContent: content ? { ...content, data } : null,
  } as unknown as PresentationState
  return { screen, templates, presentation, obsScene: snapshot.obsScene }
}
