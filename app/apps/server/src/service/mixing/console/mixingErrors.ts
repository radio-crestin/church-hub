/** A mix value the console can't take (a channel it doesn't have, a level out of range): the request's fault. */
export class MixingInputError extends Error {}

/** No console answers: nothing is written. */
export class MixingNotConnectedError extends Error {
  constructor() {
    super('The mixer is not connected')
  }
}
