import type { SessionClip } from './types'

/** A clip with the defaults: from the file's start, at its own speed, untouched. */
export function sessionClip(
  fields: Partial<SessionClip> &
    Pick<SessionClip, 'ref' | 'candidates' | 'start' | 'length'>,
): SessionClip {
  return {
    offset: 0,
    rate: 1,
    gainDb: 0,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    ...fields,
  }
}
