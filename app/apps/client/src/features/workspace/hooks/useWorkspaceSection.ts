import type { LucideIcon } from 'lucide-react'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import type { WorkspaceSection } from '../types'

/**
 * A section of a page's workspace, shown or hidden from the bar beside it.
 * The device keeps the choice under `storageKey`.
 */
export function useWorkspaceSection(
  storageKey: string,
  icon: LucideIcon,
  startsShown: boolean,
): WorkspaceSection {
  const [isShown, setShown] = usePersistedBoolean(storageKey, startsShown)
  return { icon, isShown, setShown }
}
