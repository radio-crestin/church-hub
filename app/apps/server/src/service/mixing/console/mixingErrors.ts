/** A mix value the console can't take (a channel it doesn't have, a level out of range): the request's fault. */
export class MixingInputError extends Error {}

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
