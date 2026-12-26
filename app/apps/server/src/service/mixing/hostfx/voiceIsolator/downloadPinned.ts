import type { PinnedDownload } from './voiceIsolatorPackages'
import {
  DownloadError,
  downloadChecked,
} from '../../../../utils/downloadChecked'
import { text } from '../../planText/planText'
import { SaidError } from '../../planText/SaidError'

/** Downloads `file`, checked against its pinned SHA-256, and says in the app's language why it couldn't. */
export async function downloadPinned(
  pinned: PinnedDownload,
  file: string,
): Promise<void> {
  try {
    await downloadChecked(pinned, file)
  } catch (error) {
    if (!(error instanceof DownloadError)) throw error
    const said =
      error.reason === 'refused'
        ? text('install.refused', { status: error.status ?? 0 })
        : text(
            error.reason === 'damaged'
              ? 'install.damaged'
              : 'install.unreachable',
          )
    throw new SaidError(error.message, said)
  }
}
