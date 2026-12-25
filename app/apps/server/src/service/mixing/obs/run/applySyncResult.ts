import { recordSyncApplied } from './recordSyncApplied'
import { patchRun, syncState } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'
import { obsRequester } from '../obsRequester'
import { upsertSyncProfile } from '../profiles/upsertSyncProfile'
import { applySyncSettings } from '../sync/applySyncSettings'
import { readSyncSettings } from '../sync/readSyncSettings'
import type {
  AppliedSettings,
  MeasuredSound,
  SoundOffset,
  SyncProfile,
  SyncRun,
  SyncSettings,
} from '../types'

/** What changed in OBS since the test measured, in words; empty when nothing did. */
function changedSince(run: SyncRun, now: SyncSettings): string[] {
  const sounds = [run.audio, run.other].flatMap((sound) => {
    const current = [now.audio, now.other].find((n) => n?.name === sound?.name)
    return sound && current && current.offsetMs !== sound.syncOffsetMs
      ? [
          `${sound.name}'s sync offset (${sound.syncOffsetMs} → ${current.offsetMs} ms)`,
        ]
      : []
  })
  const cameras = run.cameras.flatMap((c) => {
    const current = now.cameras.find((n) => n.name === c.name)
    return current && current.renderDelayMs !== c.renderDelayMs
      ? [
          `${c.name}'s Render Delay (${c.renderDelayMs} → ${current.renderDelayMs} ms)`,
        ]
      : []
  })
  return [...sounds, ...cameras]
}

/** The planned offset, with how late the sound was when the test heard it. */
const planned = (
  { name, toMs }: { name: string; toMs: number },
  heard?: MeasuredSound,
): SoundOffset => ({
  name,
  offsetMs: toMs,
  ...(heard?.delayMs !== undefined && { delayMs: heard.delayMs }),
  ...(heard?.unsure !== undefined && { unsure: heard.unsure }),
})

/**
 * Sets what the last test measured in OBS. Refuses when those settings
 * changed in OBS since the test, unless forced. `saveAs` keeps the result as
 * a profile, for the test's scene.
 */
export async function applySyncResult(
  options: { saveAs?: string; force?: boolean } = {},
): Promise<{
  run: SyncRun
  before: SyncSettings
  applied: AppliedSettings
  profile?: SyncProfile
}> {
  const { run } = syncState()
  const plan = run?.status === 'measured' ? run.plan : undefined
  if (!run || !plan) {
    throw new MixingConflictError(
      'There is no measurement to apply: run a sync test first.',
    )
  }
  const obs = obsRequester()
  const before = await readSyncSettings(
    obs,
    run.audio.name,
    plan.cameras.map((c) => c.name),
    plan.other?.name,
  )
  if (!options.force) {
    const now = await readSyncSettings(
      obs,
      run.audio.name,
      run.cameras.map((c) => c.name),
      plan.other?.name,
    )
    const changed = changedSince(run, now)
    if (changed.length) {
      throw new MixingConflictError(
        `OBS changed since the test: ${changed.join(', ')}. Measure again, or apply anyway.`,
      )
    }
  }
  const applied = await applySyncSettings(obs, {
    audio: planned(plan.audio, run.audio),
    ...(plan.other && { other: planned(plan.other, run.other) }),
    cameras: plan.cameras.map((c) => ({
      name: c.name,
      renderDelayMs: c.renderDelayToMs,
    })),
  })
  recordSyncApplied('the sync test', before, applied)
  const profile = options.saveAs
    ? upsertSyncProfile({
        name: options.saveAs,
        scene: run.scene,
        settings: applied,
        runId: run.id,
      })
    : undefined
  patchRun({
    applied: {
      at: new Date().toISOString(),
      settings: applied,
      ...(profile && { profile: profile.name }),
    },
  })
  return { run, before, applied, ...(profile && { profile }) }
}
