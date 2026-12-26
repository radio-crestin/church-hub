import { dirname, join } from 'node:path'

import { getBackgroundMediaDir } from '../getBackgroundMediaDir'

/** Where a gallery file's still is kept, beside the gallery's own folder. */
export const mediaStillPath = (id: string): string =>
  join(dirname(getBackgroundMediaDir()), 'stills', `${id}.webp`)
