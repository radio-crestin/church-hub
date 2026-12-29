/**
 * This page's own Mixing writes, from when each is asked for until its answer is here, and the change groups each
 * logged. Undo reads it: until the change log on screen shows them, the last change made here is one of these.
 */
export interface OwnWrite {
  /** When its answer came, on the page's own count of writes (writeClock); null while it is on its way. */
  endedAt: number | null
  /** The change groups it logged, as the server's answer names them. */
  groups: string[]
  /** Its last request was refused, or no answer came: it may be in the log all the same. */
  failed: 'refused' | 'unanswered' | null
  /** Settles with it. */
  ended: Promise<void>
}

/** A write on its way, as whoever sends it reports on it. */
export interface OpenWrite {
  /** One of its requests answered: what it logged. */
  answered: (groups: string[]) => void
  /** One was refused, with what it logged all the same. */
  refused: (groups: string[]) => void
  /** One got no answer: a lost connection, a timeout. */
  unanswered: () => void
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
    failed: null,
    ended: new Promise((resolve) => {
      settle = resolve
    }),
  }
  const report =
    (failed: OwnWrite['failed']) =>
    (groups: string[] = []) => {
      write.failed = failed
      write.groups = [...new Set([...write.groups, ...groups])]
    }
  show([...writes, write])
  return {
    answered: report(null),
    refused: report('refused'),
    unanswered: report('unanswered'),
    end: () => {
      write.endedAt = ++clock
      settle()
      const old = writes.length - KEPT
      show(writes.filter((w, i) => i >= old || w.endedAt === null))
    },
  }
}
