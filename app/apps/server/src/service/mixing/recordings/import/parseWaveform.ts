import { type Dirent, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'

import { finite } from './finite'
import { isMixerAudioDevice } from './isMixerAudioDevice'
import { parseValueTree } from './parseValueTree'
import { parseXml } from './parseXml'
import {
  readTracktionProject,
  type TracktionProject,
} from './readTracktionProject'
import { sessionClip } from './sessionClip'
import type {
  ParsedSession,
  ParseOptions,
  SessionClip,
  SessionTrack,
} from './types'
import { descendants, type XmlNode } from './xmlNodes'

// Waveform / Tracktion edits (.tracktionedit): audio tracks (in folders too) and their AUDIOCLIPs, times in seconds.
// A clip's source is a file path (relative to the edit) or a project item "830407/128591f", looked up in the
// project's .tracktion file, which lists each item's file relative to the project folder.

const PROJECT_ITEM = /^([0-9a-f]+)[/_]([0-9a-f]+)$/i

/** The folder's entries, or none when it can't be listed. */
function list(dir: string): Dirent[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

/** The .tracktion files near the edit (its folder and two above) and in the folders the user gave. */
function findProjects(
  editFile: string,
  folders: string[],
): Map<number, TracktionProject> {
  const dirs = new Set<string>()
  let dir = dirname(editFile)
  for (let i = 0; i < 3; i++, dir = dirname(dir)) dirs.add(dir)
  for (const folder of folders) {
    dirs.add(folder)
    for (const e of list(folder)) {
      if (e.isDirectory()) dirs.add(join(folder, e.name))
    }
  }
  const projects = new Map<number, TracktionProject>()
  for (const d of dirs) {
    for (const e of list(d)) {
      if (!e.isFile() || !e.name.toLowerCase().endsWith('.tracktion')) continue
      const project = readTracktionProject(join(d, e.name))
      if (project && !projects.has(project.id)) {
        projects.set(project.id, project)
      }
    }
  }
  return projects
}

function readEdit(file: string): XmlNode {
  const buf = readFileSync(file)
  const text = buf.subarray(0, 64).toString('utf8').trimStart()
  const root = text.startsWith('<')
    ? parseXml(buf.toString('utf8'))
    : parseValueTree(buf)
  if (root.name !== 'EDIT') {
    throw new Error('not a Waveform/Tracktion edit (no EDIT element)')
  }
  return root
}

/** Native path separators for a path written on another system. */
function localPath(p: string): string {
  return sep === '/' ? p.replace(/\\/g, '/') : p.replace(/\//g, '\\')
}

function isAbsoluteAnywhere(p: string): boolean {
  return isAbsolute(p) || /^[A-Za-z]:[\\/]/.test(p)
}

/** "L" or "R" (JUCE's channel set description): the file channel a clip plays, when it's one side only. */
function clipChannels(value: string | undefined): number[] | undefined {
  const parts = value?.trim().split(/\s+/) ?? []
  if (parts.length !== 1) return undefined
  if (/^l(eft)?$/i.test(parts[0] as string)) return [0]
  if (/^r(ight)?$/i.test(parts[0] as string)) return [1]
  return undefined
}

/** "In 5" → [5]; "In 1 + In 2" → [1, 2]; "X-AIR ASIO Driver: Input 3" → [3]. */
function inputNumbers(name: string): number[] {
  return [...name.matchAll(/\b(?:in|input)\s*(\d{1,2})\b/gi)].map((m) =>
    Number(m[1]),
  )
}

/**
 * The edit's <INPUTDEVICES>: each INPUTDEVICE (named "In 3", or a stereo pair "In 1 + In 2") and the tracks it
 * records onto (its INPUTDEVICEDESTINATION's targetTrack, or the device's own targetTrack in older edits) →
 * track.input. `fromMixer`: a device name, or the edit's device settings, name the console's USB audio.
 */
function readInputs(
  edit: XmlNode,
  byId: Map<string, SessionTrack>,
): { fromMixer: boolean } {
  let fromMixer = false
  for (const device of descendants(edit, 'INPUTDEVICE')) {
    const name = device.attrs.name?.trim() ?? ''
    if (Object.values(device.attrs).some(isMixerAudioDevice)) fromMixer = true
    const numbers = inputNumbers(name)
    if (!name || numbers.length === 0) continue
    const targets = [device, ...descendants(device, 'INPUTDEVICEDESTINATION')]
      .map((n) => n.attrs.targetTrack ?? n.attrs.targetID)
      .filter((id): id is string => Boolean(id))
    for (const id of targets) {
      const track = byId.get(id)
      if (track && !track.input) track.input = { name, numbers }
    }
  }
  // Device settings kept in the edit (Waveform writes the wave device it recorded from in some versions).
  for (const node of [
    ...descendants(edit, 'WAVEDEVICE'),
    ...descendants(edit, 'DEVICESETUP'),
    ...descendants(edit, 'AUDIODEVICE'),
  ]) {
    if (Object.values(node.attrs).some(isMixerAudioDevice)) fromMixer = true
  }
  return { fromMixer }
}

/** A Waveform (Tracktion) edit's audio tracks, in folders too, and their audio clips. */
export function parseWaveform(
  editFile: string,
  options: ParseOptions,
): ParsedSession {
  const edit = readEdit(editFile)
  const projects = findProjects(editFile, options.mediaFolders)
  const warnings = new Set<string>()
  const skipped: string[] = []
  const tracks: SessionTrack[] = []
  const byId = new Map<string, SessionTrack>()
  const searchDirs = new Set([
    dirname(editFile),
    ...[...projects.values()].map((p) => p.dir),
  ])

  const source = (
    value: string,
    clipName: string,
  ): Pick<SessionClip, 'ref' | 'candidates'> => {
    const item = PROJECT_ITEM.exec(value)
    if (item) {
      const project = projects.get(parseInt(item[1] as string, 16) >>> 0)
      const entry = project?.items.get(parseInt(item[2] as string, 16) >>> 0)
      if (project && entry) {
        const rel = localPath(entry.file)
        return {
          ref: entry.file,
          candidates: [
            isAbsoluteAnywhere(rel) ? rel : resolve(project.dir, rel),
          ],
        }
      }
      // No project file: the clip is usually named after its file.
      return { ref: `${clipName || value}.wav`, candidates: [] }
    }
    const p = localPath(value)
    if (isAbsoluteAnywhere(p)) return { ref: value, candidates: [p] }
    // JUCE resolves it as a child of the edit file's path; older edits wrote it from the edit's folder.
    return {
      ref: value,
      candidates: [resolve(editFile, p), resolve(dirname(editFile), p)],
    }
  }

  const clipOf = (c: XmlNode, name: string): SessionClip | null => {
    if (c.name === 'EDITCLIP' || c.name === 'CONTAINERCLIP') {
      warnings.add(
        `"${name}": a ${c.name === 'EDITCLIP' ? 'nested edit' : 'container'} clip is left out; render it to audio in Waveform to include it.`,
      )
      return null
    }
    const a = c.attrs
    if (c.name !== 'AUDIOCLIP' || !a.source) return null
    const speed = finite(a.speed, 1) || 1
    if (finite(a.loopLength) > 0 || finite(a.loopLengthBeats) > 0) {
      warnings.add(`"${name}": looped clips play once.`)
    }
    if (a.isReversed === '1') {
      warnings.add(`"${name}": a reversed clip plays forwards.`)
    }
    if (a.autoTempo === '1') {
      warnings.add(
        `"${name}": a clip that follows the tempo plays at its own speed.`,
      )
    }
    if (speed !== 1) {
      warnings.add(`"${name}": a clip at ${speed}× speed changes pitch too.`)
    }
    return sessionClip({
      ...source(a.source, a.name ?? ''),
      start: finite(a.start),
      length: finite(a.length),
      offset: finite(a.offset) * speed,
      rate: speed,
      gainDb: finite(a.gain),
      muted: a.mute === '1',
      fadeIn: finite(a.fadeIn),
      fadeOut: finite(a.fadeOut),
      channels: clipChannels(a.channels),
    })
  }

  let audioTracks = 0
  const visit = (node: XmlNode, folderMuted: boolean) => {
    for (const n of node.children) {
      if (n.name === 'FOLDERTRACK') {
        visit(n, folderMuted || n.attrs.mute === '1')
        continue
      }
      if (n.name !== 'TRACK') continue
      audioTracks++
      const name = n.attrs.name?.trim() || `Track ${audioTracks}`
      const clips = n.children.flatMap((c) => {
        const found = clipOf(c, name)
        return found ? [found] : []
      })
      if (clips.length === 0) {
        skipped.push(name)
        continue
      }
      const track: SessionTrack = {
        name,
        muted: folderMuted || n.attrs.mute === '1',
        clips,
      }
      tracks.push(track)
      if (n.attrs.id) byId.set(n.attrs.id, track)
    }
  }
  visit(edit, false)
  const inputs = readInputs(edit, byId)

  return {
    format: 'waveform',
    name: basename(editFile).replace(/\.(tracktionedit|trkedit)$/i, ''),
    path: editFile,
    tracks,
    skipped,
    warnings: [...warnings],
    searchDirs: [...searchDirs],
    ...(inputs.fromMixer && { inputsFromMixer: true }),
  }
}
