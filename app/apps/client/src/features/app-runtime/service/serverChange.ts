/** What a part of the app keeps of its server outside React, by what it does with it on a change. */
interface ServerState {
  /** Resolves once what it still sends has reached the server being left. */
  settled?: () => Promise<unknown>
  /** Forgets what it knew of that server: another one answers from here. */
  forget?: () => void
}

const kept = new Set<ServerState>()

/**
 * The app goes from the phone's own copy of the church to its computer
 * without starting over (changeServer): ids, rights and times of one mean
 * nothing on the other. A module that keeps any of them outside React and
 * React Query says here how it lets go.
 */
export function onServerChange(state: ServerState): void {
  kept.add(state)
}

/** Resolves once nothing is on its way to the server any more. */
export async function serverStateSettled(): Promise<void> {
  await Promise.all([...kept].map((state) => state.settled?.()))
}

export function forgetServerState(): void {
  for (const state of kept) state.forget?.()
}
