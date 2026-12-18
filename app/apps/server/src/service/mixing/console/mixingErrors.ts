import type { PlanText } from '../planText/planText'

/** A mix value the console can't take (a channel it doesn't have, a level out of range): the request's fault. */
export class MixingInputError extends Error {
  /** `code`: what the app says in the person's words (errors and toasts); the message stays for agents and logs. */
  constructor(
    message: string,
    readonly code?: string,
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
export class MixingConflictError extends Error {
  /** The same refusal in the person's words, for the app to say (409 `data.text`). */
  constructor(
    message: string,
    readonly text?: PlanText,
  ) {
    super(message)
  }
}

/** No snapshot, backup, locator or file by that id: 404. */
export class MixingNotFoundError extends Error {}

/** A file bigger than a scene ever is: 413, refused before it is read. */
export class MixingTooLargeError extends Error {}
