import { readFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, resolve, sep } from 'node:path'

import { finite } from './finite'
import { sessionClip } from './sessionClip'
import type {
  ParsedSession,
  ParseOptions,
  SessionClip,
  SessionTrack,
} from './types'

// Reaper projects (.rpp): a text tree of "<TAG args" blocks closed by ">", one setting per line. Each TRACK's ITEMs
// have POSITION, LENGTH, MUTE, FADEIN/FADEOUT and takes (VOLPAN, SOFFS, PLAYRATE, CHANMODE, <SOURCE … FILE "…">);
// the selected take plays. Times are seconds. REC holds the track's record input.

interface Block {
  tag: string
  args: string[]
  /** Lines and sub-blocks in order. */
  body: Array<{ line: string[] } | { block: Block }>
}

/** Splits a line into words: "quoted with spaces", 'single', `back`. */
function rppWords(line: string): string[] {
  const words: string[] = []
  let i = 0
  while (i < line.length) {
    while (line[i] === ' ' || line[i] === '\t') i++
    if (i >= line.length) break
    const quote = line[i] as string
    if (quote === '"' || quote === "'" || quote === '`') {
      const end = line.indexOf(quote, i + 1)
      words.push(line.slice(i + 1, end < 0 ? line.length : end))
      i = end < 0 ? line.length : end + 1
    } else {
      let end = i
      while (end < line.length && line[end] !== ' ' && line[end] !== '\t') end++
      words.push(line.slice(i, end))
      i = end
    }
  }
  return words
}

function parseBlocks(text: string): Block {
  const root: Block = { tag: '', args: [], body: [] }
  const stack = [root]
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const top = stack.at(-1) as Block
    if (line.startsWith('<')) {
      const [tag = '', ...args] = rppWords(line.slice(1))
      const block: Block = { tag, args, body: [] }
      top.body.push({ block })
      stack.push(block)
    } else if (line === '>') {
      if (stack.length > 1) stack.pop()
    } else {
      top.body.push({ line: rppWords(line) })
    }
  }
  const project = root.body.find(
    (e): e is { block: Block } => 'block' in e,
  )?.block
  if (!project || project.tag !== 'REAPER_PROJECT') {
    throw new Error('not a Reaper project (no REAPER_PROJECT)')
  }
  return project
}

function lines(block: Block): string[][] {
  return block.body
    .filter((e): e is { line: string[] } => 'line' in e)
    .map((e) => e.line)
}

function blocks(block: Block, tag: string): Block[] {
  return block.body
    .filter((e): e is { block: Block } => 'block' in e && e.block.tag === tag)
    .map((e) => e.block)
}

function setting(block: Block, key: string): string[] | undefined {
  return lines(block)
    .find((l) => l[0] === key)
    ?.slice(1)
}

interface Take {
  name?: string
  volume: number
  offset: number
  rate: number
  preservePitch: boolean
  chanMode: number
  source?: Block
}

const newTake = (): Take => ({
  volume: 1,
  offset: 0,
  rate: 1,
  preservePitch: false,
  chanMode: 0,
})

/** An item's takes: the settings before the first TAKE line are the first take's. */
function takes(item: Block): { takes: Take[]; selected: number } {
  let current = newTake()
  const list: Take[] = [current]
  let selected = 0
  for (const entry of item.body) {
    if ('block' in entry) {
      if (entry.block.tag === 'SOURCE' && !current.source) {
        current.source = entry.block
      }
      continue
    }
    const [key, ...args] = entry.line
    if (key === 'TAKE') {
      current = newTake()
      list.push(current)
      if (args.includes('SEL')) selected = list.length - 1
    } else if (key === 'NAME') current.name = args[0]
    // VOLPAN volume pan volume2 pan-law: both volumes apply.
    else if (key === 'VOLPAN') {
      current.volume =
        finite(args[0], 1) * (args.length > 2 ? finite(args[2], 1) : 1)
    } else if (key === 'SOFFS') current.offset = finite(args[0])
    else if (key === 'PLAYRATE') {
      current.rate = finite(args[0], 1) || 1
      current.preservePitch = args[1] === '1'
    } else if (key === 'CHANMODE') current.chanMode = finite(args[0])
  }
  return { takes: list, selected }
}

interface SourceFile {
  file?: string
  startPos: number
  reversed: boolean
  kind: string
}

/** The audio file a SOURCE plays, and where in it: SECTION sources wrap another source. */
function sourceFile(source: Block): SourceFile {
  if (source.args[0] === 'SECTION') {
    const inner = blocks(source, 'SOURCE')[0]
    const startPos = finite(setting(source, 'STARTPOS')?.[0])
    const reversed = (finite(setting(source, 'MODE')?.[0]) & 2) === 2
    const found: SourceFile = inner
      ? sourceFile(inner)
      : { startPos: 0, reversed: false, kind: 'EMPTY' }
    return {
      ...found,
      startPos: found.startPos + startPos,
      reversed: reversed || found.reversed,
    }
  }
  return {
    file: setting(source, 'FILE')?.[0],
    startPos: 0,
    reversed: false,
    kind: source.args[0] ?? '',
  }
}

const toDb = (gain: number) => (gain > 0 ? 20 * Math.log10(gain) : -150)

/**
 * A track's record input (REC's second field) as input numbers: 0-511 the mono hardware input k+1, 1024 + k the
 * stereo pair from k+1. ReaRoute/loopback (512+), multichannel (2048), MIDI (4096) and none (negative) are no input.
 * The .rpp doesn't name the device (reaper.ini does), so "In N" is the device's Nth input, the console's USB N when
 * it is the console's.
 */
function recInput(value: string | undefined): number[] {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0 || n >= 2048) return []
  const first = (n & 1023) + 1
  if (first > 512) return []
  return n & 1024 ? [first, first + 1] : [first]
}

/** One item's selected take as a clip, or null (MIDI, no file). */
function itemClip(
  item: Block,
  name: string,
  dir: string,
  recordPath: string,
  warnings: Set<string>,
): SessionClip | null {
  const { takes: list, selected } = takes(item)
  const take = list[selected] as Take
  if (list.length > 1 && setting(item, 'ALLTAKES')?.[0] === '1') {
    warnings.add(
      `"${name}": only the selected take of an item playing all takes is imported.`,
    )
  }
  if (!take.source) return null
  const src = sourceFile(take.source)
  if (!src.file) {
    if (src.kind !== 'MIDI') {
      warnings.add(
        `"${name}": a ${src.kind || 'source'} item with no file is left out.`,
      )
    }
    return null
  }
  if (src.reversed) warnings.add(`"${name}": a reversed item plays forwards.`)
  if (take.rate !== 1) {
    warnings.add(
      `"${name}": an item at ${take.rate}× rate ${take.preservePitch ? 'is not time-stretched: its pitch changes too' : 'plays as varispeed'}.`,
    )
  }
  if (setting(item, 'LOOP')?.[0] === '1') {
    // Items loop their source only when longer than it; most recorded items aren't.
    warnings.add(`"${name}": items set to loop their source play it once.`)
  }
  const file = src.file.replace(/\\/g, sep === '/' ? '/' : '\\')
  const candidates = isAbsolute(file)
    ? [file]
    : [
        resolve(dir, file),
        ...(recordPath ? [resolve(dir, recordPath, file)] : []),
      ]
  // CHANMODE: 0 normal, 1 reverse stereo, 2 mono (mixed), 3 left, 4 right.
  const channels =
    take.chanMode === 3
      ? [0]
      : take.chanMode === 4
        ? [1]
        : take.chanMode === 1
          ? [1, 0]
          : undefined
  if (take.chanMode === 2) {
    warnings.add(`"${name}": a stereo item set to mono is imported as stereo.`)
  }
  return sessionClip({
    ref: src.file,
    candidates,
    start: finite(setting(item, 'POSITION')?.[0]),
    length: finite(setting(item, 'LENGTH')?.[0]),
    offset: take.offset + src.startPos,
    rate: take.rate,
    gainDb: toDb(take.volume),
    muted: setting(item, 'MUTE')?.[0] === '1',
    fadeIn: finite(setting(item, 'FADEIN')?.[1]),
    fadeOut: finite(setting(item, 'FADEOUT')?.[1]),
    channels,
  })
}

/** A Reaper project's tracks and their items' selected takes. */
export function parseReaper(
  projectFile: string,
  _options: ParseOptions,
): ParsedSession {
  const project = parseBlocks(readFileSync(projectFile, 'utf8'))
  const dir = dirname(projectFile)
  const recordPath = setting(project, 'RECORD_PATH')?.[0] ?? ''
  const warnings = new Set<string>()
  const skipped: string[] = []
  const tracks: SessionTrack[] = []

  blocks(project, 'TRACK').forEach((track, i) => {
    const name = setting(track, 'NAME')?.[0]?.trim() || `Track ${i + 1}`
    const muted = setting(track, 'MUTESOLO')?.[0] === '1'
    const clips = blocks(track, 'ITEM').flatMap((item) => {
      const c = itemClip(item, name, dir, recordPath, warnings)
      return c ? [c] : []
    })
    const numbers = recInput(setting(track, 'REC')?.[1])
    if (clips.length === 0) skipped.push(name)
    else {
      tracks.push({
        name,
        muted,
        clips,
        ...(numbers.length && {
          input: { name: numbers.map((k) => `In ${k}`).join(' + '), numbers },
        }),
      })
    }
  })
  // Reaper gives every new track Input 1: when every track records from it, no input was set up, and the names decide.
  if (tracks.every((t) => !t.input || t.input.name === 'In 1')) {
    for (const t of tracks) delete t.input
  }

  return {
    format: 'reaper',
    name: basename(projectFile).replace(/\.rpp(-bak)?$/i, ''),
    path: projectFile,
    tracks,
    skipped,
    warnings: [...warnings],
    searchDirs: [dir],
  }
}
