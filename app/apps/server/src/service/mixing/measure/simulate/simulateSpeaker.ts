import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { seededNoise } from './seededNoise'
import { simulationFor } from './simulationFor'
import { synthesizeIr } from './synthesizeIr'
import type { SimulatedSpeaker, SimulationOverrides } from './types'
import { encodeWavFloat32 } from '../../audio/encodeWavFloat32'
import type { MicPosition, Room, Speaker } from '../../rooms/types'
import type { CaptureRecord } from '../store/types'
import { averageSamples } from '../sweep/averageSamples'

/**
 * A dry run of one speaker at one mic position, with no console or sound
 * card: the room's impulse response synthesised from its geometry
 * (simulationFor), each of the `repeats` takes with its own mic noise and
 * the takes averaged, as the sweeps of a real measurement are; written to
 * the measurement folder's `captures/` for measure_analyze to read as an
 * impulse response.
 */
export function simulateSpeaker(run: {
  room: Room
  speaker: Speaker
  mic: MicPosition
  dir: string
  sampleRate: number
  /** How long the impulse response runs past the direct sound (s): the sweep's silence. */
  silenceS: number
  roomRt60: number | null
  repeats: number
  overrides: SimulationOverrides
}): { record: CaptureRecord; simulation: SimulatedSpeaker } {
  const { spec, direct, reflections } = simulationFor(
    run.room,
    run.speaker,
    run.mic,
    run.overrides,
    run.roomRt60,
  )
  const seconds = direct.delayMs / 1000 + run.silenceS
  const size = run.room.dimensions
  const room = synthesizeIr(
    spec,
    direct,
    reflections,
    run.sampleRate,
    seconds,
    size ? size.length * size.width * size.height : null,
  )
  const noiseRms = 10 ** (spec.noiseDbfs / 20)
  const takes = Array.from({ length: run.repeats }, (_, take) => {
    const noise = seededNoise(spec.seed + 1 + take, room.length)
    return room.map((v, i) => v + (noise[i] ?? 0) * noiseRms)
  })
  const ir = averageSamples(takes)
  // Stored with `/` on every OS, as captureSpeaker's.
  const file = `captures/${run.speaker.id}__${run.mic.id}-ir.wav`
  mkdirSync(join(run.dir, 'captures'), { recursive: true })
  writeFileSync(join(run.dir, file), encodeWavFloat32(ir, run.sampleRate))
  const peak = ir.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
  return {
    simulation: spec,
    record: {
      speakerId: run.speaker.id,
      micPositionId: run.mic.id,
      ir: file,
      sampleRate: run.sampleRate,
      peakDbfs: Math.round(20 * Math.log10(peak) * 10) / 10,
      noiseFloorDbfs: spec.noiseDbfs,
      ...(run.repeats > 1 && { repeats: run.repeats }),
      synchronized: true,
      simulated: true,
      warnings: [],
      warningTexts: [],
      date: new Date().toISOString(),
    },
  }
}
