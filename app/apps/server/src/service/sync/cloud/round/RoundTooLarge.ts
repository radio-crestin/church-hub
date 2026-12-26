/**
 * This round is too large for the server itself (RoundLimits). Thrown before
 * the round writes any row, or after changes of its own that the next one
 * simply finds sent: a helper then runs it from the start.
 */
export class RoundTooLarge extends Error {
  constructor(what: string) {
    super(`Sync round too large: ${what}`)
    this.name = 'RoundTooLarge'
  }
}
