import type { PlanText } from '../planText/planText'

/**
 * A mix value the console can't take (a channel it doesn't have, a level out
 * of range): the request's fault. `message` is for agents; `said`, when a
 * person can hit it from the app, is the same in the app's language.
 */
export class MixingInputError extends Error {
  constructor(
    message: string,
    readonly said?: PlanText,
  ) {
    super(message)
  }
}

/** The caller lacks the permission this call needs (installing, opening folders on this computer). */
export class MixingPermissionError extends Error {}

/** No console answers: nothing is written. */
export class MixingNotConnectedError extends Error {
  constructor() {
    super('The mixer is not connected')
  }
}

/** The call can't run in the state things are in now (a second check on one signal page, a test already running, OBS live, nothing to undo). */
export class MixingConflictError extends Error {}

/** No snapshot, backup, locator or file by that id: 404. */
export class MixingNotFoundError extends Error {}

/** A file bigger than a scene ever is: 413, refused before it is read. */
export class MixingTooLargeError extends Error {}
