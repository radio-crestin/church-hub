import {
  type FxParamDef,
  fxParams,
  isWingModelAddress,
  wingModelParamAt,
  wingModelParams,
  wingNamedModelOf,
} from '@church-hub/mixer-osc'

import { consoleParameters } from './consoleParameters'
import { type MixerFamily, mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind } from '../types'

/**
 * Blocks that load one of many models, whose parameters are the model's: an
 * effect slot (X32, X Air, WING), and a WING's gate, compressor, EQ and tone
 * filter. A model's parameters are numbered (`/fx/2/par/03`); what the
 * number means depends on the model held now.
 */
interface ModelBlocks {
  /** Whether the address says which model a block holds (`/fx/2/type`). */
  holdsModel(address: string): boolean
  /** The block a numbered parameter is in, and its number; null when this family says nothing of them. */
  placeOf(address: string): { typeAddress: string; index: number } | null
  /** A model's parameters, in the units people use. */
  paramsOf(typeAddress: string, model: string): FxParamDef[]
  /** The model a parameter with a name of its own belongs to; null for one that is always there. */
  namedModelOf(address: string): { typeAddress: string; model: string } | null
}

const FX_TYPE = /^\/fx\/\d\/type$/
const FX_PAR = /^(\/fx\/\d)\/par\/(\d{2})$/

const none = () => null

const BLOCKS: Record<MixerFamily, ModelBlocks> = {
  // An X32 gives its effects' parameters as bare 0-100 %.
  x32: {
    holdsModel: (address) => FX_TYPE.test(address),
    placeOf: none,
    paramsOf: () => [],
    namedModelOf: none,
  },
  xair: {
    holdsModel: (address) => FX_TYPE.test(address),
    placeOf: (address) => {
      const [, slot, index] = FX_PAR.exec(address) ?? []
      return slot && index
        ? { typeAddress: `${slot}/type`, index: Number(index) }
        : null
    },
    paramsOf: (_typeAddress, model) => fxParams(model),
    namedModelOf: none,
  },
  wing: {
    holdsModel: isWingModelAddress,
    placeOf: wingModelParamAt,
    paramsOf: (typeAddress, model) => {
      const block = wingModelParamAt(parAddress(typeAddress, 1))?.block
      return block ? wingModelParams(block, model) : []
    },
    namedModelOf: wingNamedModelOf,
  },
}

export const modelBlocks = (kind: ConsoleKind): ModelBlocks =>
  BLOCKS[mixerFamily(kind)]

/** `/fx/2/type`, 3 → `/fx/2/par/03`. */
export const parAddress = (typeAddress: string, index: number): string =>
  typeAddress.replace(
    /\/(type|mode)$/,
    `/par/${String(index).padStart(2, '0')}`,
  )

/** Every effect slot's parameters, on the X32 and the X Air (/fx/N/par/01..64). */
const FX_PARAMS = 64

/** What each of a WING's blocks can hold, found once among its twelve thousand parameters. */
const wingResets = new Map<string, string[]>()

/**
 * The addresses the console sets by itself when Church Hub writes this one:
 * loading another model into a block sets its parameters to that model's
 * defaults. Announced with the write (OwnWrites), so what the console
 * reports of them as it takes it is Church Hub's, never the operator's move.
 */
export function modelResets(kind: ConsoleKind, address: string): string[] {
  const { holdsModel, placeOf, namedModelOf } = modelBlocks(kind)
  if (!holdsModel(address)) return []
  if (mixerFamily(kind) !== 'wing') {
    return Array.from({ length: FX_PARAMS }, (_, i) =>
      parAddress(address, i + 1),
    )
  }
  const known = wingResets.get(address)
  if (known) return known
  const node = address.slice(0, address.lastIndexOf('/') + 1)
  const resets = consoleParameters(kind)
    .filter((own) => own.address.startsWith(node))
    .map((own) => own.address)
    .filter(
      (own) => (placeOf(own) ?? namedModelOf(own))?.typeAddress === address,
    )
  wingResets.set(address, resets)
  return resets
}
