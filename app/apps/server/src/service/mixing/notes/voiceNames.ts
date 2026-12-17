/**
 * How channels are named on a church's console, in English and Romanian:
 * enough to guess who sings while Church Hub has no performers (area 6).
 */
export const VOICE_ROLES = [
  'lead-vocal',
  'backing-vocal',
  'choir',
  'speaker',
] as const

export type VoiceRole = (typeof VOICE_ROLES)[number]

/** A name that is a voice of this role, checked in this order. */
export const VOICE_PATTERNS: Array<[VoiceRole, RegExp]> = [
  [
    'speaker',
    /preach|predic|pastor|sermon|speech|speaker|amvon|pupitru|pulpit|lectern|\bmc\b|\bhost\b/i,
  ],
  ['choir', /choir|\bcor(ul|uri)?\b|\bcoral/i],
  ['backing-vocal', /\bb\.?g?v\b|\bbv\s?\d|\bbgv|backing|\bback\b|\bbk\s?vox/i],
  [
    'lead-vocal',
    /vox|vocal|\bvoc\b|voice|voce|solist|\bsolo\b|singer|\blead\b|\bld\b|cant(or|are)|\bmic\b/i,
  ],
]

/** Instruments a "lead"/"solo"/"mic" name may also carry ("Lead Gtr", "Mic Kick"): not a voice. */
export const INSTRUMENT_NAME =
  /gtr|guit|chit|key|piano|pian|org|bass|\bbas\b|drum|kick|snare|tom|\boh\b|hat|cymb|sax|tromp|trp|viol|vioar|cello|flaut|flute|click|track|playback|laptop|\bpc\b/i

/** Instruments the vocals share their range with: carve space against them. */
export const COMPETING_NAME = /gtr|guit|chit|key|piano|pian|org|synth|pad/i
