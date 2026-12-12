import type { LiveContent, LiveContentKind, LiveEventName } from './types'

/** The presentation as the events compare it, one state to the next. */
export interface PresentationSnapshot {
  content: LiveContent
  isPresenting: boolean
  isHidden: boolean
}

/** The event for moving within an item; null for kinds that don't announce it. */
const MOVED: Record<LiveContentKind, LiveEventName | null> = {
  song: 'song.slide_changed',
  bible: 'bible.verse_changed',
  announcement: null,
  media: null,
}

function isLoaded(snapshot: PresentationSnapshot): boolean {
  return snapshot.isPresenting && snapshot.content.type !== null
}

/**
 * The events between two presentation states, in the order they happened:
 * what left the screens before what came on. Blanking the screens hides
 * what they showed; showing them again shows it again.
 */
export function deriveContentEvents(
  prev: PresentationSnapshot,
  next: PresentationSnapshot,
): LiveEventName[] {
  const events: LiveEventName[] = []
  const was = prev.content.visible ? prev.content : null
  const now = next.content.visible ? next.content : null
  const sameItem = was && now && was.key === now.key

  if (!prev.isHidden && next.isHidden) events.push('screen.blanked')
  if (was?.kind && !sameItem) events.push(`${was.kind}.hidden`)
  if (isLoaded(prev) && !isLoaded(next)) events.push('presentation.cleared')
  if (prev.isHidden && !next.isHidden) events.push('screen.unblanked')
  if (now?.kind && !sameItem) events.push(`${now.kind}.shown`)

  const moved = now?.kind ? MOVED[now.kind] : null
  if (
    sameItem &&
    moved &&
    (was.position !== now.position || was.text !== now.text)
  ) {
    events.push(moved)
  }
  return events
}
