import { analysisSchema } from './analysisSchema'
import type { MeasurementResultsView } from './types'
import { readMeasurementCorrections } from '../store/readMeasurementCorrections'
import { readMeasurementResults } from '../store/readMeasurementResults'
import type { PeqBand } from '../store/types'

/** A measurement's analysis and applied corrections, read from its folder, in the shape the Rooms view shows. */
export function readResultsView(
  roomId: string,
  measurementId: string,
): MeasurementResultsView {
  const raw = readMeasurementResults(roomId, measurementId)
  const corrections = readMeasurementCorrections(roomId, measurementId)
  if (!raw) {
    return {
      measurementId,
      analysed: false,
      speakers: [],
      modes: [],
      rt60: null,
      alignment: null,
      correctionsAppliedAt: corrections?.appliedAt ?? null,
    }
  }
  const analysis = analysisSchema.parse(raw)
  const applied = (speakerId: string, suggested: PeqBand[] | undefined) =>
    corrections?.plans.some((p) => p.speakerId === speakerId)
      ? (corrections?.override?.[speakerId]?.peq ?? suggested ?? [])
      : null
  return {
    measurementId,
    analysed: true,
    speakers: Object.entries(analysis.speakers).map(([speakerId, s]) => ({
      speakerId,
      name: s.name ?? speakerId,
      role: s.role ?? null,
      freqHz: s.average?.freqs ?? [],
      measuredDb: s.average?.magnitudeDb ?? [],
      targetDb: s.eq?.targetDb ?? null,
      suggestions: s.suggestions ?? {},
      appliedPeq: applied(speakerId, s.suggestions?.peq),
    })),
    modes: (analysis.room?.measuredModes ?? []).map((m) => ({
      type: m.type,
      freqHz: m.freqHz,
      gainDb: m.gainDb,
      label: m.nearestMode?.label ?? null,
    })),
    rt60: analysis.room?.rt60
      ? {
          bands: Object.entries(analysis.room.rt60.bands)
            .filter((entry): entry is [string, number] => entry[1] !== null)
            .map(([hz, seconds]) => ({ freqHz: Number(hz), seconds }))
            .sort((a, b) => a.freqHz - b.freqHz),
          midSeconds: analysis.room.rt60.mid ?? null,
          targetMidSeconds: analysis.room.rt60.targetMid ?? null,
        }
      : null,
    alignment: analysis.alignment
      ? {
          referenceSpeakerId: analysis.alignment.referenceSpeakerId ?? null,
          delaysMs: analysis.alignment.delays ?? {},
          reliable: analysis.alignment.reliable ?? true,
          unreliableBecause: analysis.alignment.unreliableBecause ?? [],
          unreliableTexts: analysis.alignment.unreliableTexts ?? [],
        }
      : null,
    correctionsAppliedAt: corrections?.appliedAt ?? null,
  }
}
