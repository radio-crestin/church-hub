import type { SourceKind } from '../../stage'
import type { InputRole } from '../types'

/** Name patterns per role, checked in order (a "Bass Drum" is a kick before it is a bass). Romanian church words too. */
const BY_NAME: Array<[InputRole, RegExp[]]> = [
  ['kick', [/kick|bd\b|bass ?drum/]],
  ['snare', [/snare|\bsn\b|\bsd\b/]],
  ['tom', [/\btom|floor|\bft\b|\brack\b/]],
  ['hihat', [/hi-?hat|\bhh\b|\bhat\b/]],
  ['overhead', [/\boh\b|overhead|cymbal|ride/]],
  ['drum-room', [/room|ambi|crowd/]],
  ['percussion', [/perc|conga|bongo|cajon|shaker|tamb/]],
  ['click', [/click|\bclk\b|metronom/]],
  [
    'playback',
    [/playback|track|\bpb\b|spotify|walk-?in|laptop|\busb\b|\bmp3\b|negativ/],
  ],
  ['bass', [/bass|\bbs\b|\bbas\b/]],
  ['acoustic-guitar', [/ac(oustic)? ?g(ui)?t|\bagtr|\bag\b|chitar[aă] ac/]],
  ['electric-guitar', [/gtr|guit|\beg\b|chitar/]],
  ['piano', [/piano|\bpno\b|grand|\bpian\b/]],
  ['keys', [/key|synth|organ|org[aă]\b|rhodes|\bkbd\b|nord|clape/]],
  ['backing-vocal', [/\bbv|bgv|back(ing)? ?v|choir|harmony|\bbvox|\bcor\b/]],
  [
    'speech',
    [
      /speech|\bmc\b|host|announce|talk|pastor|podium|lectern|pulpit|amvon|predic/,
    ],
  ],
  ['lead-vocal', [/vox|voc|sing|lead|\blv\b|voce/]],
]

/** The role a stage source's kind suggests when the name says nothing. */
const BY_SOURCE_KIND: Partial<Record<SourceKind, InputRole>> = {
  'bass-amp': 'bass',
  'guitar-amp': 'electric-guitar',
  'acoustic-guitar': 'acoustic-guitar',
  piano: 'piano',
  keys: 'keys',
  'drum-kit': 'overhead',
  drum: 'tom',
  vocalist: 'lead-vocal',
  playback: 'playback',
}

/** The role a channel or source name suggests ("Kick In", "Tom 2", "Ana Vox", "Amvon"), else its source's kind. */
export function guessRole(name: string, sourceKind?: SourceKind): InputRole {
  const text = ` ${name.toLowerCase()} `
  const found = BY_NAME.find(([, patterns]) =>
    patterns.some((p) => p.test(text)),
  )
  if (found) return found[0]
  return (sourceKind && BY_SOURCE_KIND[sourceKind]) ?? 'other'
}
