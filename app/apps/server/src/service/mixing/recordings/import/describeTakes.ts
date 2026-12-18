import { statSync } from 'node:fs'

import { probeAudio } from './probeAudio'
import type { AudioInfo, ImportTake, ParsedSession, SessionTake } from './types'
import { mixingLogger } from '../../logger'

/** "62:00.0": minutes, seconds and tenths. */
function clock(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`
}

async function describe(
  session: ParsedSession,
  infos: Map<string, AudioInfo>,
  take: SessionTake,
): Promise<ImportTake & { start: number }> {
  const files = take.inEdit
    ? [
        ...new Set(
          session.tracks.flatMap((t) =>
            t.clips.flatMap((c) =>
              c.take === take.id && c.file ? [c.file] : [],
            ),
          ),
        ),
      ]
    : (take.files ?? [])
  const own = new Map<string, AudioInfo>()
  for (const file of files) {
    const info =
      infos.get(file) ??
      (await probeAudio(file).catch((error) => {
        mixingLogger.debug('Import: a take file not read', {
          file,
          error: String(error),
        })
        return undefined
      }))
    if (info) own.set(file, info)
  }
  let bytes = 0
  let time = Number.POSITIVE_INFINITY
  for (const file of files) {
    const stat = statSync(file, { throwIfNoEntry: false })
    if (!stat) continue
    bytes += stat.size
    time = Math.min(time, stat.mtimeMs)
  }
  const rates = [...new Set([...own.values()].map((i) => i.sampleRate))].sort(
    (a, b) => a - b,
  )
  const seconds = take.inEdit
    ? take.end - take.start
    : Math.max(0, ...[...own.values()].map((i) => i.frames / i.sampleRate))
  return {
    id: take.id,
    label:
      take.label ??
      (take.number !== undefined
        ? `Take ${take.number}`
        : `Take at ${clock(take.start * 1000)}`),
    date:
      take.date ??
      (Number.isFinite(time) ? new Date(time).toISOString() : null),
    durationMs: Math.round(seconds * 1000),
    files: files.length,
    bytes,
    sampleRate: rates.length === 1 ? (rates[0] as number) : null,
    sampleRates: rates,
    inEdit: take.inEdit,
    start: take.start,
  }
}

/** Each take with its date (its files' time), length, files, size and rate, oldest first. */
export async function describeTakes(
  session: ParsedSession,
  infos: Map<string, AudioInfo>,
): Promise<ImportTake[]> {
  if (!session.takes) return []
  const described = await Promise.all(
    session.takes.map((take) => describe(session, infos, take)),
  )
  const dated = described.every((t) => t.date)
  return described
    .sort(
      (a, b) =>
        (dated ? (a.date as string).localeCompare(b.date as string) : 0) ||
        a.start - b.start,
    )
    .map(({ start: _, ...t }) => t)
}
