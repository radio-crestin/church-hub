import { appPath } from '~/utils/appBasepath'
import type { LinkedKind } from './findLocalId'

/** The web app's address of a synced item, the same on every device of its church. */
export const appLinkOf = (kind: LinkedKind, uuid: string) =>
  `${window.location.origin}${appPath(`/${kind}/${uuid}`)}`
