import { emitMixingEvent } from '../mixingEvents'

/** Tells the pages the list changed (started, exited, a viewer came or went): they read it again. */
export function notifyTerminalsChanged(): void {
  emitMixingEvent({ type: 'terminals' })
}
