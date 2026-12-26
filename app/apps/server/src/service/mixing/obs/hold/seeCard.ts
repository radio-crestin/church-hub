import { type CardLook, noteCard } from './cardClock'
import { straightInputs } from './straightInputs'
import { noteStall } from './surePlace'
import { stopCardWatch, watchCard } from './watchCard'
import type { OutputStatus } from '../../broadcast/types'

/** What the mix's own feed says of the card's clock. */
const mixLook = ({ cardAheadMs }: OutputStatus): CardLook | null =>
  cardAheadMs === null ? null : { run: 'mix', aheadMs: cardAheadMs }

interface SeeAs {
  /** The mix's, when OBS plays it: it counts the card too. */
  output?: OutputStatus | null
  /** A camera test begins: a sound nobody keeps in sync yet counts too. */
  testing?: boolean
  /** A test's: how late the card's sound came, instead of what was measured. */
  lateMs?: number
}

/**
 * One look at the mixer's card: how far its clock ran ahead, and whether a computer that stalled made its sound come
 * late. It is watched while OBS has an input of its own for it, heard or muted, whoever else uses the card.
 */
export async function seeCard({
  output,
  testing = false,
  lateMs,
}: SeeAs = {}): Promise<CardLook | null> {
  const watches = testing || straightInputs().length > 0
  if (!watches) await stopCardWatch()
  const watched = watches ? await watchCard() : null
  const card = watched ?? (output ? mixLook(output) : null)
  noteCard(card)
  noteStall(watched && (lateMs ?? watched.lateMs ?? null))
  return card
}
