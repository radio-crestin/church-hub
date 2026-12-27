import { access, mkdir, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'

import { copySound } from './copySound'
import { KEEP_FREE_BYTES } from './startAiMixingImport'
import type { RepairPlan } from './types'
import { whenFree } from './whenFree'
import { saveInBackground } from '../../../../db/writeTurns'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { text } from '../../planText/planText'
import { deleteRecordingAnalyses } from '../analysis/deleteRecordingAnalyses'
import {
  forgetPeaksRead,
  lastPeaksRead,
} from '../analysis/finishedRecordingPeaks'
import { isFinished } from '../analysis/isFinished'
import { runAnalysis } from '../analysis/runAnalysis'
import { diskSpace } from '../diskSpace'
import { runningImports } from '../import/runningImports'
import { listRecordings } from '../listRecordings'
import { trackPath } from '../recordingPaths'
import type { ImportedFrom, Recording } from '../types'
import { upsertRecording } from '../upsertRecording'

/** Copies a plan's tracks again, each beside its file here and then over it: a stop leaves the file as it was. */
async function copyAgain(
  { copies }: RepairPlan,
  signal: AbortSignal,
): Promise<void> {
  const beforeBlock = whenFree(signal)
  for (const { from, to } of copies) {
    const part = `${to}.part`
    try {
      await mkdir(dirname(to), { recursive: true })
      await copySound(from, part, { beforeBlock, onBytes: () => {}, signal })
      if (signal.aborted) return
      await rename(part, to)
    } finally {
      await rm(part, { force: true })
    }
  }
}

/** The recording after its check: whole, or saying that there was no room for its sound (it is looked at next time). */
function checked(
  recording: Recording,
  { copies, silent }: RepairPlan,
  fits: boolean,
): Recording {
  const imported = recording.imported as ImportedFrom
  const noRoom = text('aiMixingRecordings.missing.room')
  const missing = (imported.missing ?? []).filter((m) => m.key !== noRoom.key)
  const updatedAt = new Date().toISOString()
  if (!fits) {
    return {
      ...recording,
      imported: { ...imported, missing: [...missing, noRoom] },
      updatedAt,
    }
  }
  return {
    ...recording,
    durationMs: Math.max(
      recording.durationMs,
      ...copies.map((c) => c.from.wav.durationMs),
    ),
    imported: { ...imported, missing, silent },
    updatedAt,
  }
}

/** One recording repaired, and checked for good; one without room for its sound says so and is looked at next time. */
async function repair(
  plan: RepairPlan,
  recording: Recording,
  signal: AbortSignal,
): Promise<void> {
  // Deleted while it was looked at.
  if (!listRecordings().some((r) => r.id === recording.id)) return
  const bytes = plan.copies.reduce((sum, c) => sum + c.from.wav.dataBytes, 0)
  const fits =
    !plan.copies.length || bytes <= diskSpace().freeBytes - KEEP_FREE_BYTES
  // A waveform being read keeps the old files open, and would be kept as this sound's.
  const waveformRead = () =>
    lastPeaksRead(recording.id)?.done.catch(() => undefined)
  if (fits && plan.copies.length) {
    await waveformRead()
    await copyAgain(plan, signal)
    await waveformRead()
  }
  if (signal.aborted) return
  await saveInBackground(() => {
    // As it is now: it may have been renamed while its sound was copied.
    const now = listRecordings().find((r) => r.id === recording.id)
    if (now) upsertRecording(checked(now, plan, fits))
    if (fits && plan.copies.length) deleteRecordingAnalyses(recording.id)
  })
  emitMixingEvent({ type: 'recordings' })
  // A page open on it reads its waveform again.
  if (fits && plan.copies.length) {
    forgetPeaksRead(recording.id)
    emitMixingEvent({ type: 'waveform', targets: [recording.id] })
  }
  if (!plan.copies.length && !plan.silent) return
  mixingLogger.info("An import from AI Mixing's files was checked", {
    id: recording.id,
    copiedAgain: fits ? plan.copies.length : 0,
    noRoomFor: fits ? 0 : plan.copies.length,
    silent: plan.silent,
  })
}

/** Whether AI Mixing's folder it came from is there: it may be on a disk that isn't plugged in now. */
const isSourceThere = (recording: Recording) =>
  access((recording.imported as ImportedFrom).from).then(
    () => true,
    () => false,
  )

/** What one recording needs; null when there is no telling (its files can't be read): it is looked at again next time. */
async function planOf(recording: Recording): Promise<RepairPlan | null> {
  try {
    return await runAnalysis({
      kind: 'repairs',
      recording: {
        id: recording.id,
        from: (recording.imported as ImportedFrom).from,
        tracks: recording.tracks.map((track) => ({
          index: track.index,
          path: trackPath(recording, track),
        })),
      },
    })
  } catch (error) {
    mixingLogger.error("An import from AI Mixing's files can't be checked", {
      id: recording.id,
      error: String(error),
    })
    return null
  }
}

/**
 * Looks once at each recording brought from AI Mixing before its sound was checked: tracks missing, cut short or
 * empty here are copied again from AI Mixing's files, in place, and one with no sound in AI Mixing either is marked
 * so. One whose AI Mixing folder isn't there now waits for a start that finds it. Waits while a service is live or a
 * recording runs.
 */
export async function repairImports(): Promise<void> {
  const unchecked = listRecordings().filter(
    ({ imported, ...recording }) =>
      isFinished(recording) &&
      imported?.format === 'aiMixing' &&
      imported.progress === 1 &&
      imported.silent === undefined,
  )
  if (!unchecked.length) return
  for (const recording of unchecked) {
    await whenFree(new AbortController().signal)()
    if (!(await isSourceThere(recording))) continue
    const plan = await planOf(recording)
    if (!plan) continue
    // Deleting the recording stops its repair and waits for its files (deleteRecording).
    const abort = new AbortController()
    const done = repair(plan, recording, abort.signal)
      .catch((error) =>
        mixingLogger.error('Repairing an import from AI Mixing failed', {
          id: recording.id,
          error: String(error),
        }),
      )
      .finally(() => runningImports.delete(recording.id))
    runningImports.set(recording.id, { abort, done })
    await done
  }
}
