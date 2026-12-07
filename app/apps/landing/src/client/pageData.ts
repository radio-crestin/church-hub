import { CLIENT_DATA_ID, type ClientData } from '../pages/clientData'

/** The release and the words the page was built with (src/pages/clientData.ts). */
export function readPageData(): ClientData {
  const json = document.getElementById(CLIENT_DATA_ID)?.textContent
  if (!json) throw new Error(`#${CLIENT_DATA_ID} is missing from the page`)
  return JSON.parse(json)
}
