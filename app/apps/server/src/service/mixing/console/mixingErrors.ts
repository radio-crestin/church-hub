import type { PlanText } from '../planText/planText'

/**
 * A mix value the console can't take (a channel it doesn't have, a level out
 * of range): the request's fault. `message` is for agents and the log; what a
 * person sees in the app's language is `said` (a text with its values) or
 * `code` (a refusal the app knows by name), given as the second argument.
 */
export class MixingInputError extends Error {
  readonly said?: PlanText
  readonly code?: string

  constructor(message: string, saidOrCode?: PlanText | string) {
    super(message)
    if (typeof saidOrCode === 'string') this.code = saidOrCode
    else this.said = saidOrCode
  }
}

/** The caller lacks the permission this call needs (installing, opening folders on this computer). */
export class MixingPermissionError extends Error {
  constructor(
    message: string,
    /** The same refusal in the person's words, for the app to say. */
    readonly said?: PlanText,
  ) {
    super(message)
  }
}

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
