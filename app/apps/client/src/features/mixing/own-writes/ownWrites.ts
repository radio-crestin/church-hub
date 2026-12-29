/**
 * This page's own Mixing writes, from when each is asked for until its answer is here, and the change groups each
 * logged. Undo reads it: until the change log on screen shows them, the last change made here is one of these.
 */
export interface OwnWrite {
  /** When its answer came, on the page's own count of writes (writeClock); null while it is on its way. */
  endedAt: number | null
  /** The change groups it logged, as the server's answer names them. */
  groups: string[]
  /** Its last request was refused, or never answered. */
  failed: boolean
  /** Settles with it. */
  ended: Promise<void>
}

/** A write on its way, as whoever sends it reports on it. */
export interface OpenWrite {
  /** One of its requests answered: what it logged. */
  answered: (groups: string[]) => void
  failed: (groups: string[]) => void
  /** Nothing more to send. */
  end: () => void
}

/** How many ended ones are kept: far more than are made between two reads of the log. */
const KEPT = 50

let clock = 0
let writes: OwnWrite[] = []
const listeners = new Set<() => void>()

function show(next: OwnWrite[]) {
  writes = next
  for (const listener of listeners) listener()
}

/** Now, on the page's count of writes: a log asked for now holds every write that ended by this. */
export const writeClock = () => clock

export const ownWrites = () => writes

export function onOwnWrites(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function beginOwnWrite(): OpenWrite {
  let settle = () => {}
  const write: OwnWrite = {
    endedAt: null,
    groups: [],
    failed: false,
    ended: new Promise((resolve) => {
      settle = resolve
    }),
  }
  const report = (failed: boolean) => (groups: string[]) => {
    write.failed = failed
    write.groups = [...new Set([...write.groups, ...groups])]
  }
  show([...writes, write])
  return {
    answered: report(false),
    failed: report(true),
    end: () => {
      write.endedAt = ++clock
      settle()
      const old = writes.length - KEPT
      show(writes.filter((w, i) => i >= old || w.endedAt === null))
    },
  }
}
