import {
  describeSignInsFromBefore,
  removeSignInsFromBefore,
} from './deviceSignIns'
import { signInsRenewedAt } from './renewOpenSignIns'
import {
  readAccessLinks,
  removeAccessLinks,
} from '../access-links/accessLinkStore'
import type { AccessLink } from '../access-links/types'

/** What Settings › Phones says of the sign-ins from before the encryption. */
export interface OldSignIns {
  count: number
  /** Epoch ms one was last used; null: not since the update. */
  lastUsedAt: number | null
}

/** A link for the church network made before it was encrypted carried its sign-in readable. */
const isOldLink = ({ kind, createdAt }: AccessLink): boolean =>
  kind === 'network' && createdAt < (signInsRenewedAt() ?? 0)

export function describeOldSignIns(): OldSignIns {
  const { count, lastUsedAt } = describeSignInsFromBefore()
  return {
    count: count + readAccessLinks().filter(isOldLink).length,
    lastUsedAt,
  }
}

/** Ends every code, link and sign-in that goes back to before the encryption. */
export function removeOldSignIns(): void {
  removeSignInsFromBefore()
  removeAccessLinks(
    readAccessLinks()
      .filter(isOldLink)
      .map(({ id }) => id),
  )
}
