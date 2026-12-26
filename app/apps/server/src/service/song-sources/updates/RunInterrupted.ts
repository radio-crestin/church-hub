/** The run stops where it is, to go on later: a service began. No failure. */
export class RunInterrupted extends Error {
  constructor() {
    super('The song updates stopped: a service is live')
    this.name = 'RunInterrupted'
  }
}
