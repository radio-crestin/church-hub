/**
 * A synced item's identity in an address (`/songs/<uuid>`), not this
 * database's own id (`/songs/12`): the church's uuid is the same on every
 * device, the local id isn't.
 */
export const isSyncUuid = (param: string) =>
  !/^\d+$/.test(param) && /^[0-9A-Za-z-]{8,64}$/.test(param)
