type Line = Array<() => void>

let taken = false
const line: Line = []
/** What someone saves goes first: a page that opens never keeps it waiting. */
const saves: Line = []

function letNextIn() {
  const next = saves.shift() ?? line.shift()
  taken = next !== undefined
  if (!next) return
  next()
  setImmediate(letNextIn)
}

/** Takes the round of the event loop under way, unless another work has it. */
function takeRound(): boolean {
  if (taken) return false
  taken = true
  setImmediate(letNextIn)
  return true
}

/**
 * For work done in pieces on the server's only thread: its next piece runs in
 * a round of the event loop of its own, after whatever came in meanwhile. All
 * such work stands in one line: with a turn each in the same round, six
 * searches at once held a slide for six turns.
 */
export function nextTurn(): Promise<void> {
  return waitIn(line)
}

function waitIn(chosen: Line): Promise<void> {
  const turn = new Promise<void>((resolve) => chosen.push(resolve))
  takeRound()
  return turn
}

/**
 * For a request about to be answered: a page that opens asks for dozens of
 * things at once, and each begins in a turn of its own too.
 */
export async function beginInTurn(isSave: boolean): Promise<void> {
  if (!takeRound()) await waitIn(isSave ? saves : line)
}
