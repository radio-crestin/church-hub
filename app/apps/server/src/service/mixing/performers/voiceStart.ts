import type { Performer, VoiceType } from './types'
import { voiceComp } from './voiceComp'
import type { EqMove, VoiceStart } from './voiceStartTypes'

/** Lowest useful note of each range, roughly: the high-pass sits under it. */
const HPF_BY_TYPE: Record<VoiceType, number> = {
  bass: 70,
  baritone: 90,
  tenor: 110,
  alto: 140,
  'mezzo-soprano': 150,
  soprano: 180,
  spoken: 100,
}

/** Where the boom and the mud of each range sit (Hz). */
const LOW_MID_BY_TYPE: Record<VoiceType, number> = {
  bass: 200,
  baritone: 220,
  tenor: 250,
  alto: 300,
  'mezzo-soprano': 320,
  soprano: 350,
  spoken: 250,
}

const HIGH_VOICES: VoiceType[] = ['alto', 'mezzo-soprano', 'soprano']

/**
 * Starting points for one voice on its channel, from its profile: the
 * high-pass by voice type, corrective EQ for its problem areas, compression
 * for how they sing, de-essing and whether a gate helps.
 */
export function voiceStart(
  performer: Pick<Performer, 'role' | 'voice'>,
): VoiceStart {
  const { voice, role } = performer
  const type = voice.type ?? (role === 'speaker' ? 'spoken' : undefined)
  const problems = new Set(voice.problems ?? [])
  const supporting = role === 'backing-vocal' || role === 'choir'
  const watch: string[] = []

  let hpfHz = type ? HPF_BY_TYPE[type] : 100
  const hpfWhy = [
    type
      ? `${type} voice: nothing useful below about ${hpfHz} Hz`
      : 'voice type unknown: 100 Hz is a safe start, ask what range they sing',
  ]
  if (supporting) {
    hpfHz += 30
    hpfWhy.push('backing and choir sit higher to leave the low end to the lead')
  }
  if (problems.has('plosives')) {
    hpfHz += 20
    hpfWhy.push('plosives: a higher cut takes the pops')
    watch.push(
      'plosives: a foam windscreen or singing slightly across the mic helps more than EQ',
    )
  }
  if (problems.has('thin')) {
    hpfHz -= 20
    hpfWhy.push('thin voice: keep what low end there is')
  }
  if (voice.micDistance === 'on-the-grille') {
    hpfHz += 20
    hpfWhy.push('sings on the grille: proximity effect adds boom')
  }

  const lowMid = type ? LOW_MID_BY_TYPE[type] : 250
  const eq: EqMove[] = [
    ...(problems.has('boomy-low-mids')
      ? [
          {
            type: 'PEQ' as const,
            hz: lowMid,
            gainDb: -3,
            q: 1.4,
            why: 'boomy low mids: cut where this range booms',
          },
        ]
      : []),
    ...(problems.has('muddy')
      ? [
          {
            type: 'PEQ' as const,
            hz: Math.round(lowMid * 1.4),
            gainDb: -2.5,
            q: 1.2,
            why: 'muddy: clear the 300-500 Hz build-up',
          },
        ]
      : []),
    ...(problems.has('nasal')
      ? [
          {
            type: 'PEQ' as const,
            hz: 1000,
            gainDb: -3,
            q: 2,
            why: 'nasal: narrow cut around 1 kHz, sweep 800 Hz-1.5 kHz to find it',
          },
        ]
      : []),
    ...(problems.has('harsh-2-4k')
      ? [
          {
            type: 'PEQ' as const,
            hz: 3000,
            gainDb: -3,
            q: 2,
            why: 'harsh 2-4 kHz: narrow cut; if only when they push, use the compressor key filter or a dynamic EQ instead',
          },
        ]
      : []),
    ...(problems.has('thin')
      ? [
          {
            type: 'PEQ' as const,
            hz: Math.round(lowMid * 0.8),
            gainDb: 2,
            q: 1,
            why: 'thin: a little body',
          },
        ]
      : []),
    ...(supporting && !problems.has('harsh-2-4k')
      ? [
          {
            type: 'PEQ' as const,
            hz: 3000,
            gainDb: -1.5,
            q: 1,
            why: 'backing: a little less presence than the lead, so the lead stays on top',
          },
        ]
      : []),
    ...(!supporting && !problems.has('harsh-2-4k') && !problems.has('sibilance')
      ? [
          {
            type: 'HShv' as const,
            hz: 10000,
            gainDb: 1.5,
            q: 0.7,
            why: 'lead: a touch of air, only if the mic is dull (check the mic profile first)',
          },
        ]
      : []),
  ]
  if (problems.has('breathy'))
    watch.push(
      'breathy: heavy compression and makeup raise the breath noise; compress gently and ride the fader',
    )
  if (problems.has('too-quiet') || voice.level === 'quiet')
    watch.push(
      'quiet singer: get them closer to the mic before adding gain; more gain means more stage spill and earlier feedback',
    )
  if (problems.has('too-loud') || voice.level === 'loud')
    watch.push(
      'loud singer: lower the preamp gain so peaks stay under -6 dBFS; the compressor then catches the rest',
    )
  if (voice.movesAround)
    watch.push(
      "moves around the mic: the level swings; compress a little more and keep the wedge in the mic's null wherever they stand",
    )

  const sibilant = problems.has('sibilance')
  const deEssHz: [number, number] =
    type && HIGH_VOICES.includes(type) ? [6500, 9000] : [5000, 8000]
  return {
    hpf: { hz: hpfHz, why: hpfWhy.join('; ') },
    eq,
    comp: voiceComp(role, voice, problems),
    deEss: {
      needed: sibilant,
      hz: deEssHz,
      why: sibilant
        ? `sibilance: de-ess ${deEssHz[0] / 1000}-${deEssHz[1] / 1000} kHz (a de-esser insert, or the compressor's key filter)`
        : 'no sibilance noted: add a de-esser only if the s sounds hiss in the full mix',
    },
    gate: {
      needed: false,
      why:
        role === 'backing-vocal'
          ? 'only if the mic picks up a loud stage between their parts: an expander (6-10 dB range), never a hard gate that cuts words'
          : 'vocals rarely need a gate: it cuts quiet words and breaths; mute the mic between songs instead',
    },
    watch,
  }
}
