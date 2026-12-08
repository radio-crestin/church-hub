/**
 * Another tab of this browser holds the database and can't share it: a
 * browser without Web Locks or BroadcastChannel, or an older version of
 * the app still open there.
 */
export class OtherTabError extends Error {
  constructor() {
    super('church_hub_open_in_another_tab')
  }
}
