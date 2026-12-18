import { readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

import { finite } from './finite'
import { ImportWarnings } from './ImportWarnings'
import { parseXml } from './parseXml'
import { sessionClip } from './sessionClip'
import type {
  ParsedSession,
  ParseOptions,
  SessionClip,
  SessionTrack,
} from './types'
import {
  at,
  child,
  children,
  descendants,
  valueAt,
  type XmlNode,
} from './xmlNodes'

// Ableton Live sets (.als, gzipped XML): each AudioTrack's arrangement clips
// (MainSequencer/Sample/ArrangerAutomation/Events/AudioClip). The timeline is in beats at the set's tempo; a warped
// clip maps its beats to the file's seconds through its warp markers, an unwarped one plays at its own speed from
// LoopStart (seconds).

/** The largest set unpacked: real ones are a few MB; a gzip bomb stops here instead of filling the memory. */
const MAX_SET_BYTES = 256 * 1024 * 1024

function readSet(file: string): XmlNode {
  const raw = readFileSync(file)
  const text =
    raw[0] === 0x1f && raw[1] === 0x8b
      ? gunzipSync(raw, { maxOutputLength: MAX_SET_BYTES }).toString('utf8')
      : raw.toString('utf8')
  const root = parseXml(text)
  if (root.name !== 'Ableton' || !child(root, 'LiveSet')) {
    throw new Error('not an Ableton Live set')
  }
  return root
}

const isTrue = (value: string | undefined) => value === 'true'

/** The tempo, and whether it changes over the set (automation with more than one value). */
function tempo(set: XmlNode): { bpm: number; changes: boolean } {
  const master = child(set, 'MainTrack') ?? child(set, 'MasterTrack')
  const node = at(master, 'DeviceChain', 'Mixer', 'Tempo')
  const bpm = finite(valueAt(node, 'Manual'), 120) || 120
  const targetId = at(node, 'AutomationTarget')?.attrs.Id
  const envelope =
    targetId === undefined
      ? undefined
      : descendants(master ?? set, 'AutomationEnvelope').find(
          (e) => valueAt(e, 'EnvelopeTarget', 'PointeeId') === targetId,
        )
  const values = new Set(
    envelope
      ? descendants(envelope, 'FloatEvent').map((e) => e.attrs.Value)
      : [],
  )
  return { bpm, changes: values.size > 1 }
}

interface Marker {
  beat: number
  sec: number
}

/** File seconds at a clip's beat, through its warp markers (the end ones extended). */
function warp(markers: Marker[], beat: number, secondsPerBeat: number): number {
  const [first, second] = markers
  if (!first) return beat * secondsPerBeat
  if (!second) return first.sec + (beat - first.beat) * secondsPerBeat
  let i = 0
  while (i < markers.length - 2 && beat > (markers[i + 1] as Marker).beat) i++
  const a = markers[i] as Marker
  const b = markers[i + 1] as Marker
  return a.sec + ((beat - a.beat) * (b.sec - a.sec)) / (b.beat - a.beat || 1)
}

/** The sample's file: absolute Path (Live 11+), else RelativePath from the project folder, else by name. */
function fileOf(
  fileRef: XmlNode | undefined,
  setDir: string,
): Pick<SessionClip, 'ref' | 'candidates'> {
  const absolute = valueAt(fileRef, 'Path')
  const relative = at(fileRef, 'RelativePath')
  const relValue = relative?.attrs.Value
  // Live 10 and older: <RelativePath><RelativePathElement Dir="Samples"/>…</RelativePath> and <Name Value="x.wav"/>.
  const oldDirs = children(relative, 'RelativePathElement').map(
    (e) => e.attrs.Dir ?? '',
  )
  const name = valueAt(fileRef, 'Name')
  const relPath =
    relValue || (name ? join(...oldDirs.filter(Boolean), name) : '')
  const candidates = [
    ...(relPath ? [resolve(setDir, relPath)] : []),
    ...(absolute ? [absolute] : []),
  ]
  return { ref: absolute || relPath || name || '?', candidates }
}

/** One arrangement clip as session clips: a looped clip longer than its loop gives one clip per pass. */
function clipsOf(
  c: XmlNode,
  name: string,
  setDir: string,
  secondsPerBeat: number,
  warnings: ImportWarnings,
): SessionClip[] {
  const startBeat = finite(valueAt(c, 'CurrentStart'), finite(c.attrs.Time))
  const endBeat = finite(valueAt(c, 'CurrentEnd'), startBeat)
  const loop = child(c, 'Loop')
  const loopStart = finite(valueAt(loop, 'LoopStart'))
  const loopEnd = finite(valueAt(loop, 'LoopEnd'))
  const startRelative = finite(valueAt(loop, 'StartRelative'))
  const looping = isTrue(valueAt(loop, 'LoopOn'))
  const warped = isTrue(valueAt(c, 'IsWarped'))
  const markers = children(child(c, 'WarpMarkers'), 'WarpMarker')
    .map((m) => ({
      beat: finite(m.attrs.BeatTime),
      sec: finite(m.attrs.SecTime),
    }))
    .sort((a, b) => a.beat - b.beat)
  const startSec = startBeat * secondsPerBeat
  const lengthSec = (endBeat - startBeat) * secondsPerBeat
  // Where the clip's content starts, in clip beats (warped) or file seconds (unwarped).
  const contentStart = loopStart + startRelative
  let offset: number
  let rate = 1
  let loopLengthSec: number
  if (warped) {
    offset = warp(markers, contentStart, secondsPerBeat)
    const ahead = warp(markers, contentStart + 1, secondsPerBeat) - offset
    rate = ahead > 0 ? ahead / secondsPerBeat : 1
    loopLengthSec = (loopEnd - loopStart) * secondsPerBeat
  } else {
    offset = contentStart
    loopLengthSec = loopEnd - loopStart
  }
  if (Math.abs(rate - 1) < 0.001) rate = 1
  else {
    warnings.add('warped', { name, percent: Math.round(rate * 1000) / 10 })
  }
  if (
    finite(valueAt(c, 'PitchCoarse')) !== 0 ||
    finite(valueAt(c, 'PitchFine')) !== 0
  ) {
    warnings.add('transposed', { name })
  }
  const base = {
    ...fileOf(at(c, 'SampleRef', 'FileRef'), setDir),
    rate,
    gainDb:
      20 * Math.log10(Math.max(1e-8, finite(valueAt(c, 'SampleVolume'), 1))),
    muted: isTrue(valueAt(c, 'Disabled')),
    fadeIn: finite(valueAt(c, 'Fades', 'FadeInLength')) * secondsPerBeat,
    fadeOut: finite(valueAt(c, 'Fades', 'FadeOutLength')) * secondsPerBeat,
  }
  const firstPass =
    looping && loopLengthSec > 0
      ? Math.max(0, (loopEnd - contentStart) * (warped ? secondsPerBeat : 1))
      : lengthSec
  if (!looping || firstPass >= lengthSec - 1e-6) {
    return [
      sessionClip({ ...base, start: startSec, length: lengthSec, offset }),
    ]
  }
  const loopOffset = warped
    ? warp(markers, loopStart, secondsPerBeat)
    : loopStart
  const clips = [
    sessionClip({
      ...base,
      start: startSec,
      length: firstPass,
      offset,
      fadeOut: 0,
    }),
  ]
  for (let t = firstPass; t < lengthSec - 1e-6; t += loopLengthSec) {
    const length = Math.min(loopLengthSec, lengthSec - t)
    clips.push(
      sessionClip({
        ...base,
        start: startSec + t,
        length,
        offset: loopOffset,
        fadeIn: 0,
        fadeOut: t + length >= lengthSec - 1e-6 ? base.fadeOut : 0,
      }),
    )
  }
  return clips
}

/** An Ableton Live set's audio tracks and their arrangement clips. */
export function parseAbleton(
  setFile: string,
  _options: ParseOptions,
): ParsedSession {
  const root = readSet(setFile)
  const set = child(root, 'LiveSet') as XmlNode
  const { bpm, changes } = tempo(set)
  const secondsPerBeat = 60 / bpm
  const setDir = dirname(setFile)
  const warnings = new ImportWarnings()
  if (changes) {
    warnings.add('tempo', { bpm: Math.round(bpm * 100) / 100 })
  }
  const skipped: string[] = []
  const tracks: SessionTrack[] = []

  for (const [i, track] of (at(set, 'Tracks')?.children ?? []).entries()) {
    const name =
      valueAt(track, 'Name', 'UserName')?.trim() ||
      valueAt(track, 'Name', 'EffectiveName')?.trim() ||
      `Track ${i + 1}`
    if (track.name !== 'AudioTrack') {
      if (track.name === 'MidiTrack') skipped.push(name)
      continue
    }
    // The track activator: Speaker off is muted.
    const muted =
      valueAt(track, 'DeviceChain', 'Mixer', 'Speaker', 'Manual') === 'false'
    const events = at(
      track,
      'DeviceChain',
      'MainSequencer',
      'Sample',
      'ArrangerAutomation',
      'Events',
    )
    const clips = children(events, 'AudioClip').flatMap((c) =>
      clipsOf(c, name, setDir, secondsPerBeat, warnings),
    )
    if (clips.length === 0) skipped.push(name)
    else tracks.push({ name, muted, clips })
  }

  return {
    format: 'ableton',
    name: basename(setFile).replace(/\.als$/i, ''),
    path: setFile,
    tracks,
    skipped,
    warnings: warnings.list(),
    searchDirs: [setDir],
  }
}
