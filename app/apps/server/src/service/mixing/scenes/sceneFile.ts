import { getSceneSchema, parseScene } from '@church-hub/mixer-osc'

import { isSoundNode } from '../console/mixScope'
import {
  MAX_SCENE_NAME,
  type MixSceneWithLines,
  SCENE_FAMILIES,
  type SceneFamily,
  type SceneKind,
} from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The first line of a Church Hub scene file: what it is, as JSON after this mark. */
const HEADER = '#church-hub '
/** A file with fewer nodes than this isn't a whole scene. */
const MIN_NODES = 20

interface SceneFileHeader {
  kind: SceneKind
  name: string
  family: SceneFamily
  createdAt: number
}

/** A snapshot or backup as a .scn file another Church Hub (or X32-Edit) opens: one header line, then the console's lines. */
export function sceneFileText(scene: MixSceneWithLines): string {
  const header: SceneFileHeader = {
    kind: scene.kind,
    name: scene.name,
    family: scene.family,
    createdAt: scene.createdAt,
  }
  return `${HEADER}${JSON.stringify(header)}\n${scene.lines.join('\n')}\n`
}

export interface ParsedSceneFile {
  lines: string[]
  family: SceneFamily
  name: string
  kind: SceneKind | null
}

/** The Church Hub header line's fields; refused (400) when it isn't a JSON object. */
function readHeader(first: string | undefined): Partial<SceneFileHeader> {
  if (!first?.startsWith(HEADER)) return {}
  let header: unknown
  try {
    header = JSON.parse(first.slice(HEADER.length))
  } catch {
    header = null
  }
  if (typeof header !== 'object' || header === null || Array.isArray(header)) {
    throw new MixingInputError("This file's Church Hub header is damaged")
  }
  return header as Partial<SceneFileHeader>
}

/** The family a file names in its header; one Church Hub doesn't know is refused. */
function headerFamily(header: Partial<SceneFileHeader>): SceneFamily | null {
  if (header.family === undefined) return null
  if (!SCENE_FAMILIES.includes(header.family)) {
    throw new MixingInputError(
      'This file is from a console Church Hub does not know',
    )
  }
  return header.family
}

/** The node a .scn line sets: its first word. */
const nodeOfLine = (line: string) => line.split(/\s/, 1)[0]!

/**
 * Reads a scene file (Church Hub's own, or a console's .scn) and keeps only
 * its sound: the lines of nodes its console family has that are part of the
 * mix, never routing, the console's settings or its state. Throws
 * MixingInputError unless it is a whole scene of an X32 or X Air: at least
 * 20 such nodes, and most of its nodes ones the console has.
 */
export function parseSceneFile(text: string): ParsedSceneFile {
  const all = text.split(/\r?\n/)
  const header = readHeader(all[0])
  const lines = all.map((line) => line.trim()).filter((l) => l.startsWith('/'))
  const nodes = [...parseScene(lines).keys()]
  const named = headerFamily(header)
  const [family, known] = (named ? [named] : SCENE_FAMILIES)
    .map((f) => {
      const schema = getSceneSchema(f)
      return [f, nodes.filter((node) => schema.hasNode(node)).length] as const
    })
    .sort((a, b) => b[1] - a[1])[0]!
  const sound = lines.filter((line) => isSoundNode(nodeOfLine(line), family))
  if (sound.length < MIN_NODES) {
    throw new MixingInputError('This file is not a console scene')
  }
  if (known < nodes.length / 2) {
    throw new MixingInputError('This file is not a scene of an X32 or X Air')
  }
  return {
    lines: sound,
    family,
    name:
      typeof header.name === 'string'
        ? header.name.trim().slice(0, MAX_SCENE_NAME)
        : '',
    kind:
      header.kind === 'snapshot' || header.kind === 'backup'
        ? header.kind
        : null,
  }
}
