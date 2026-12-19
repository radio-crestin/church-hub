import { ringOutState } from './ringOutState'
import { summarizeRingOut } from './summarizeRingOut'
import type { RingOutRecord } from './types'
import { mixerTag } from '../../mixers/consoleTag'

/** A kept ring-out as the tools and the panel show it. */
export function ringOutView(record: RingOutRecord) {
  const { result } = record
  return {
    ringOutId: record.id,
    state: ringOutState(record),
    summary: summarizeRingOut(record),
    console: record.consoleName,
    /** The console it ran on, as changes name their mixer (null before consoles were saved). */
    mixer: mixerTag('console', record.consoleId),
    roomId: record.roomId,
    micChannel: record.micChannel,
    into: record.into,
    raise: record.raise,
    groupId: record.groupId,
    backupId: record.backupId,
    startedAt: new Date(record.startedAt).toISOString(),
    finishedAt: record.finishedAt && new Date(record.finishedAt).toISOString(),
    undoneAt: record.undoneAt && new Date(record.undoneAt).toISOString(),
    ...(result && {
      stoppedBecause: result.stoppedBecause,
      ...(result.error && { error: result.error }),
      startDb: result.startDb,
      firstRingDb: result.firstRingDb,
      stableDb: result.stableDb,
      finalDb: result.finalDb,
      gainedDb: result.gainedDb,
      notches: result.notches,
      events: result.events.map((e) =>
        e.kind === 'ring'
          ? {
              kind: e.kind,
              atDb: e.atDb,
              hz: e.candidate.hz,
              verdict: e.candidate.verdict,
              notch: e.notch,
              deepened: e.deepened,
            }
          : e,
      ),
      steps: result.steps.map((s) => ({
        levelDb: s.levelDb,
        peakDbfs: s.peakDbfs,
        rings: s.rings.map((r) => r.hz),
      })),
      notRings: result.standing,
      limits: result.limits,
    }),
  }
}
