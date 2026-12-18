import { join } from 'node:path'

import { getResourcesDir } from '../../../utils/paths'

/**
 * The folder with the church_hub package and libraries.json: the desktop
 * app's resources (`python`), else apps/server/python in the checkout.
 */
export function pythonPackageDir(): string {
  const resources = getResourcesDir()
  if (resources) return join(resources, 'python')
  // This file is at apps/server/src/service/mixing/analysis/.
  return join(import.meta.dir, '..', '..', '..', '..', 'python')
}
