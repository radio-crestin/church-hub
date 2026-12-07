import type { Strings } from '../i18n/strings'
import type { Downloads } from '../release/pickDownloads'

/** Element id of the JSON the page's script reads (src/client/pageData.ts). */
export const CLIENT_DATA_ID = 'landing-data'

/** What the browser needs to point the buttons at the visitor's installer. */
export interface ClientData {
  downloads: Downloads
  text: Pick<Strings, 'cta' | 'systems'> & {
    stars: string
  }
}

/** The JSON for a <script type="application/json">: `<` escaped, so no text closes it. */
export function serializeClientData(data: ClientData) {
  return JSON.stringify(data).replaceAll('<', '\\u003c')
}
