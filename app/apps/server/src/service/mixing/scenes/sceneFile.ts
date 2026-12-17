import { getSceneSchema, parseScene } from '@church-hub/mixer-osc'

import type { MixSceneWithLines, SceneFamily, SceneKind } from './types'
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

function readHeader(first: string | undefined): Partial<SceneFileHeader> {
  if (!first?.startsWith(HEADER)) return {}
  try {
    return JSON.parse(first.slice(HEADER.length)) as SceneFileHeader
  } catch {
    return {}
  }
}

/** How many of the scene's nodes a console family's layout knows. */
function known(nodes: string[], family: SceneFamily): number {
  const schema = getSceneSchema(family)
  return nodes.filter((node) => schema.fieldNames(node).length > 0).length
}

/**
 * Reads a scene file (Church Hub's own, or a console's .scn). Throws
 * MixingInputError unless it is a whole scene of an X32 or X Air: at least
 * 20 nodes, half of them ones the console has.
 */
export function parseSceneFile(text: string): ParsedSceneFile {
  const all = text.split(/\r?\n/)
  const header = readHeader(all[0])
  const lines = all.map((line) => line.trim()).filter((l) => l.startsWith('/'))
  const nodes = [...parseScene(lines).keys()]
  if (nodes.length < MIN_NODES) {
    throw new MixingInputError('This file is not a console scene')
  }
  const families: SceneFamily[] = header.family
    ? [header.family]
    : ['x32', 'xair']
  const [family, count] = families
    .map((f) => [f, known(nodes, f)] as const)
    .sort((a, b) => b[1] - a[1])[0]!
  if (count < nodes.length / 2) {
    throw new MixingInputError('This file is not a scene of an X32 or X Air')
  }
  return {
    lines,
    family,
    name: typeof header.name === 'string' ? header.name : '',
    kind:
      header.kind === 'snapshot' || header.kind === 'backup'
        ? header.kind
        : null,
  }
}
