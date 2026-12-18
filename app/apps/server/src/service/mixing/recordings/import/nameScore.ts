/** One spelling per instrument, so "BD", "Kick" and "Bass drum" meet. */
const SYNONYMS: Array<[string, RegExp]> = [
  ['kick', /^(kick|kik|kck|bd|bassdrum|kickdrum)$/],
  ['snare', /^(snare|snr|sn|sd)$/],
  ['hihat', /^(hihat|hh|hat|hats|hihats)$/],
  ['tom', /^(tom|toms|tm|racktom)$/],
  ['floortom', /^(floortom|ftom|ft)$/],
  ['overhead', /^(overhead|overheads|oh|ohs|ovh|cymbals?)$/],
  ['room', /^(room|rooms|amb|ambience)$/],
  ['bass', /^(bass|bs|bas|bgtr)$/],
  ['guitar', /^(guitar|guitars|gtr|gtrs|gt|guit|git|egtr|eg)$/],
  ['acoustic', /^(acoustic|ac|ag|aco|acgtr)$/],
  ['keys', /^(keys|key|kb|kbd|keyb|keyboard|keyboards)$/],
  ['piano', /^(piano|pno|pn)$/],
  ['synth', /^(synth|syn|synths)$/],
  ['organ', /^(organ|org|hammond)$/],
  ['vocal', /^(vocal|vocals|vox|voc|vo|vx|voice|lv|ld)$/],
  ['backing', /^(backing|bv|bvs|bvox|bgv|bgvs|choir)$/],
  ['left', /^(l|left|lt)$/],
  ['right', /^(r|right|rt)$/],
]

const NOISE = new Set([
  'mic',
  'ch',
  'chan',
  'channel',
  'track',
  'trk',
  'audio',
  'the',
  'stem',
  'mono',
  'st',
  'stereo',
  'di',
  'input',
  'in',
])

/** Lower-case words, joined compounds split ("HiHat", "OH-L", "Gtr2"), each in its usual spelling. */
function nameWords(name: string): string[] {
  const spaced = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .toLowerCase()
    .replace(/bass drum|kick drum/g, 'bassdrum')
    .replace(/hi[\s-]?hats?/g, 'hihat')
    .replace(/floor tom/g, 'floortom')
    .replace(/rack tom/g, 'racktom')
  return spaced
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => SYNONYMS.find(([, re]) => re.test(w))?.[0] ?? w)
}

const isNumber = (w: string) => /^\d+$/.test(w)

/** 0..1: how well two names match, from the words they share ("Lead Vox" and "Vocal Anna": 1 of 3). */
export function nameScore(a: string, b: string): number {
  const wa = nameWords(a).filter((w) => !NOISE.has(w))
  const wb = nameWords(b).filter((w) => !NOISE.has(w))
  if (wa.length === 0 || wb.length === 0) return 0
  const sa = new Set(wa)
  const sb = new Set(wb)
  // Numbers and sides tell tom 1 from tom 2 and OH L from OH R: they must agree when both have them.
  const marks = (s: Set<string>) =>
    [...s].filter((w) => isNumber(w) || w === 'left' || w === 'right')
  const ma = marks(sa)
  const mb = marks(sb)
  if (ma.length && mb.length && !ma.some((m) => sb.has(m))) return 0
  const shared = [...sa].filter((w) => sb.has(w) && !isNumber(w)).length
  if (shared === 0) return 0
  return shared / new Set([...sa, ...sb].filter((w) => !isNumber(w))).size
}
