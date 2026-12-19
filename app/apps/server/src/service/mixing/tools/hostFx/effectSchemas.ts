import { z } from 'zod'

export const EFFECT_CATEGORIES = [
  'reverb',
  'delay',
  'dynamics',
  'color',
  'eq',
  'modulation',
  'voice',
] as const

export const effectSlotIdArg = z
  .string()
  .min(1)
  .describe("The Host FX slot's id (host_fx_slots lists them)")

export const effectIdArg = z
  .string()
  .min(1)
  .optional()
  .describe(
    "The effect's id in the slot's chain (host_fx_slots lists them); may be left out when the slot has one effect",
  )

export const effectArg = z
  .string()
  .min(1)
  .describe(
    'A built-in effect id from host_fx_effects ("plate", "hall", "tempo-delay", "vocal-opto"…), ' +
      'or an installed plug-in by its effect id ("vst3:…", "clap:…") or name ("ValhallaRoom")',
  )

export const presetArg = z
  .string()
  .min(1)
  .describe(
    'A preset by name: a built-in effect\'s ("Lead vocal"; parameters it leaves out go to their defaults), ' +
      "or an installed plug-in's factory preset or preset file (host_fx_presets lists them)",
  )

export const paramsArg = z
  .record(z.string(), z.union([z.number(), z.string()]))
  .describe(
    'Built-in effect: by id, a number in the parameter\'s unit (dB, ms, Hz, %, s, BPM), or a choice by name ("division": "1/8 dotted"). ' +
      'Installed plug-in: by id or name (host_fx_params), a number in the plug-in\'s units or text it understands ("-12 dB", "Hall")',
  )
