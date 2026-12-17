/** A mix value the console can't take (a channel it doesn't have, a level out of range): the request's fault. */
export class MixingInputError extends Error {}

/** No console answers: nothing is written. */
export class MixingNotConnectedError extends Error {
  constructor() {
    super('The mixer is not connected')
  }
}

/** No snapshot, backup, locator or file by that id: 404. */
export class MixingNotFoundError extends Error {}

/** A file bigger than a scene ever is: 413, refused before it is read. */
export class MixingTooLargeError extends Error {}

/** The console answered for only part of its scene (a busy network): nothing is kept from it. */
export class MixingIncompleteError extends Error {
  constructor(missing: number) {
    super(
      `The mixer didn't answer for ${missing} parts of its scene. Try again.`,
    )
  }
}
