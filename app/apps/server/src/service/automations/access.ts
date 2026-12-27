import type { Permission } from '../users'

/** Who asks: what they may do, and whether they sit at this computer. */
export interface Access {
  may(permission: Permission): boolean
  here: boolean
}
