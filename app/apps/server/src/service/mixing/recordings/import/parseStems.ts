import { statSync } from 'node:fs'
import { basename, extname } from 'node:path'

import { audioFilesIn } from './audioFilesIn'
import { cleanStemNames } from './cleanStemNames'
import { probeAudio } from './probeAudio'
import { sessionClip } from './sessionClip'
import { type StemTakes, stemTakes } from './stemTakes'
import type {
  AudioInfo,
  ParsedSession,
  SessionTake,
  SessionTrack,
} from './types'
import { type PlanText, text } from '../../planText/planText'

// Plain audio: a folder of stems (each file a track from the start of the song, as every DAW exports them), or
// multichannel WAVs, one channel per input, as X-Live and the X32's SD cards record (a long take split into numbered
// files that follow on from each other). Stems whose names carry a take number or a date ("Kick_Take_3",
// "2026-10-18 Kick") are several takes, one per service.

interface Probed {
  file: string
  info: AudioInfo
}

const fullFile = (info: AudioInfo) => ({
  start: 0,
  length: info.frames / info.sampleRate,
})

/**
 * Stems of several takes: a track per name (the second file of a name in a take on a second track), with a clip in
 * each take that has a file of that name. Every take's clips start at 0.
 */
function takeTracks(
  probed: Probed[],
  found: StemTakes,
  fallback: string,
): SessionTrack[] {
  const names = cleanStemNames(found.files.map((f) => f.base)).map(
    (n) => n || fallback,
  )
  const tracks = new Map<string, SessionTrack>()
  const seen = new Map<string, number>()
  probed.forEach((p, i) => {
    const take = found.files[i]?.take as string
    const name = names[i] as string
    const once = `${take}\0${name}`
    const nth = seen.get(once) ?? 0
    seen.set(once, nth + 1)
    const c = sessionClip({
      ref: p.file,
      candidates: [p.file],
      file: p.file,
      ...fullFile(p.info),
      take,
    })
    const owner = found.takes.find((t) => t.id === take) as SessionTake
    owner.end = Math.max(owner.end, c.length)
    const parts =
      p.info.channels <= 2
        ? [{ name, sourceChannel: undefined }]
        : Array.from({ length: p.info.channels }, (_, ch) => ({
            name: `${name} ${ch + 1}`,
            sourceChannel: ch,
          }))
    for (const part of parts) {
      const key = `${part.name}\0${part.sourceChannel ?? ''}\0${nth}`
      let track = tracks.get(key)
      if (!track) {
        track = {
          name: part.name,
          muted: false,
          ...(part.sourceChannel !== undefined && {
            sourceChannel: part.sourceChannel,
          }),
          clips: [],
        }
        tracks.set(key, track)
      }
      track.clips.push(c)
    }
  })
  return [...tracks.values()]
}

/** Multichannel files played one after the other: a track per channel. */
function multichannelTracks(parts: Probed[]): SessionTrack[] {
  const channels = parts[0]?.info.channels ?? 0
  let start = 0
  const placed = parts.map((p) => {
    const at = start
    start += p.info.frames / p.info.sampleRate
    return { ...p, start: at }
  })
  return Array.from({ length: channels }, (_, c) => ({
    name: `Ch ${c + 1}`,
    muted: false,
    sourceChannel: c,
    clips: placed.map((p) =>
      sessionClip({
        ref: p.file,
        candidates: [p.file],
        file: p.file,
        start: p.start,
        length: p.info.frames / p.info.sampleRate,
      }),
    ),
  }))
}

/** A folder of stems or one audio file as a session. */
export async function parseStems(target: string): Promise<ParsedSession> {
  const isFolder = statSync(target).isDirectory()
  const files = isFolder ? audioFilesIn(target) : [target]
  if (files.length === 0)
    throw new Error('No WAV, AIFF or FLAC files in this folder')
  const probed: Probed[] = []
  const warnings: PlanText[] = []
  const skipped: string[] = []
  for (const file of files) {
    try {
      probed.push({ file, info: await probeAudio(file) })
    } catch (error) {
      skipped.push(`${basename(file)} (${(error as Error).message})`)
    }
  }
  if (probed.length === 0)
    throw new Error(`None of the files can be read: ${skipped.join('; ')}`)
  const name = basename(target, isFolder ? '' : extname(target))
  const base = { name, path: target, skipped, warnings, searchDirs: [] }

  const multi = probed.filter((p) => p.info.channels > 2)
  const first = multi[0]?.info
  if (
    first &&
    multi.length === probed.length &&
    multi.every(
      (p) =>
        p.info.channels === first.channels &&
        p.info.sampleRate === first.sampleRate,
    )
  ) {
    if (multi.length > 1) {
      warnings.push(
        text('import.warning.multiFiles', {
          count: multi.length,
          channels: first.channels,
        }),
      )
    }
    return {
      ...base,
      format: 'multichannel',
      tracks: multichannelTracks(multi),
      channelOrder: true,
    }
  }

  // Takes of a weekly service, by the take number or date in the names: each its own recording, like an archive edit's.
  const found = stemTakes(probed.map((p) => p.file))
  if (found) {
    return {
      ...base,
      format: 'stems',
      tracks: takeTracks(probed, found, name),
      takes: found.takes,
    }
  }

  const names = cleanStemNames(
    probed.map((p) => basename(p.file, extname(p.file))),
  )
  const tracks = probed.flatMap((p, i): SessionTrack[] => {
    const c = sessionClip({
      ref: p.file,
      candidates: [p.file],
      file: p.file,
      ...fullFile(p.info),
    })
    const stem = names[i] as string
    if (p.info.channels <= 2) return [{ name: stem, muted: false, clips: [c] }]
    return Array.from({ length: p.info.channels }, (_, ch) => ({
      name: `${stem} ${ch + 1}`,
      muted: false,
      sourceChannel: ch,
      clips: [c],
    }))
  })
  return { ...base, format: 'stems', tracks }
}
