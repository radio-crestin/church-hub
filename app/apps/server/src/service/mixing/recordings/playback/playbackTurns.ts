let last: Promise<unknown> = Promise.resolve()

/**
 * Runs what starts, changes or ends the playback one after another, in the order asked: a start waits until the
 * playback it replaces has put its channels back, so two never sound at once nor cross their routing.
 */
export function inPlaybackTurn<T>(run: () => Promise<T>): Promise<T> {
  const turn = last.then(run)
  last = turn.catch(() => {})
  return turn
}
