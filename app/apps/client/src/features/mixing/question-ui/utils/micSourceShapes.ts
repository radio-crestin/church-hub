import type { MicSource } from '../types'

/** How a source is drawn from above. */
export type SourceTopShape =
  | 'head'
  | 'heads'
  | 'cab'
  | 'drum'
  | 'cymbal'
  | 'kit'
  | 'box'
  | 'body'

/** How a source is drawn from the side. */
export type SourceSideShape = 'head' | 'box' | 'disc'

export interface MicSourceShape {
  top: SourceTopShape
  side: SourceSideShape
  /** Left to right, seen from the mic. */
  widthCm: number
  /** From its front (where the mic points) to its back. */
  depthCm: number
  /** Its size from bottom to top, seen from the side. */
  tallCm: number
  /** The usual height of the point the mic aims at (a mouth, a cone). */
  heightCm: number
}

/** A few shapes for every source, at about their real size. */
export const MIC_SOURCE_SHAPES: Record<MicSource, MicSourceShape> = {
  vocal: {
    top: 'head',
    side: 'head',
    widthCm: 18,
    depthCm: 22,
    tallCm: 24,
    heightCm: 160,
  },
  speech: {
    top: 'head',
    side: 'head',
    widthCm: 18,
    depthCm: 22,
    tallCm: 24,
    heightCm: 160,
  },
  pulpit: {
    top: 'box',
    side: 'box',
    widthCm: 60,
    depthCm: 45,
    tallCm: 40,
    heightCm: 120,
  },
  choir: {
    top: 'heads',
    side: 'head',
    widthCm: 120,
    depthCm: 22,
    tallCm: 24,
    heightCm: 165,
  },
  'acoustic-guitar': {
    top: 'body',
    side: 'box',
    widthCm: 40,
    depthCm: 12,
    tallCm: 50,
    heightCm: 100,
  },
  'guitar-cab': {
    top: 'cab',
    side: 'box',
    widthCm: 60,
    depthCm: 28,
    tallCm: 70,
    heightCm: 35,
  },
  'bass-cab': {
    top: 'cab',
    side: 'box',
    widthCm: 55,
    depthCm: 40,
    tallCm: 90,
    heightCm: 45,
  },
  kick: {
    top: 'drum',
    side: 'box',
    widthCm: 55,
    depthCm: 40,
    tallCm: 55,
    heightCm: 30,
  },
  snare: {
    top: 'drum',
    side: 'box',
    widthCm: 36,
    depthCm: 36,
    tallCm: 14,
    heightCm: 60,
  },
  tom: {
    top: 'drum',
    side: 'box',
    widthCm: 30,
    depthCm: 30,
    tallCm: 25,
    heightCm: 75,
  },
  'hi-hat': {
    top: 'cymbal',
    side: 'disc',
    widthCm: 36,
    depthCm: 36,
    tallCm: 4,
    heightCm: 90,
  },
  overheads: {
    top: 'kit',
    side: 'disc',
    widthCm: 150,
    depthCm: 110,
    tallCm: 4,
    heightCm: 110,
  },
  piano: {
    top: 'box',
    side: 'box',
    widthCm: 150,
    depthCm: 60,
    tallCm: 120,
    heightCm: 90,
  },
  organ: {
    top: 'box',
    side: 'box',
    widthCm: 130,
    depthCm: 60,
    tallCm: 110,
    heightCm: 100,
  },
  'keyboard-amp': {
    top: 'cab',
    side: 'box',
    widthCm: 45,
    depthCm: 25,
    tallCm: 50,
    heightCm: 40,
  },
  strings: {
    top: 'body',
    side: 'box',
    widthCm: 40,
    depthCm: 14,
    tallCm: 40,
    heightCm: 110,
  },
  brass: {
    top: 'body',
    side: 'box',
    widthCm: 25,
    depthCm: 25,
    tallCm: 25,
    heightCm: 140,
  },
  woodwind: {
    top: 'body',
    side: 'box',
    widthCm: 16,
    depthCm: 16,
    tallCm: 50,
    heightCm: 130,
  },
}
