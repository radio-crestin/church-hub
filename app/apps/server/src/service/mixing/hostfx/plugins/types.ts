/** An installed VST3 or CLAP plug-in, as the engine's scan found it. */
export interface PluginDescription {
  format: 'vst3' | 'clap'
  /** VST3: the class id in hex; CLAP: the plug-in id. */
  uid: string
  name: string
  vendor: string
  version: string
  /** "reverb", "delay", "dynamics", "eq", "color", "modulation", "utility" or "other". */
  category: string
  /** What the plug-in says it is (VST3 subcategories, CLAP features). */
  features: string[]
  path: string
  /** False for instruments and anything without audio in. */
  effect: boolean
}

/** The engine's plug-in catalog (`fx.plugins`): scanned only on request. */
export interface CatalogView {
  plugins: PluginDescription[]
  blocked: { path: string; reason: string; at: number }[]
  folders: {
    path: string
    format: string | null
    standard: boolean
    exists: boolean
  }[]
  scanning: boolean
  /** Bundles probed so far, and in all. */
  progress: [number, number]
  /** Unix seconds, null before the first scan. */
  scannedAt: number | null
  /** Whether this build can host plug-ins at all. */
  available: boolean
}

/** An installed plug-in's parameter (`fx.pluginParams`), in its own units. */
export interface ParamDesc {
  id: number
  name: string
  unit: string
  group?: string
  min: number
  max: number
  default: number
  value: number
  /** The value as the plug-in shows it ("-12.0 dB"). */
  text: string
  /** 0: continuous; n: n + 1 values. */
  steps: number
  choices?: string[]
  readOnly?: boolean
  hidden?: boolean
  bypass?: boolean
}

/** One parameter to set: by id or name, a number or text the plug-in reads. */
export interface ParamSet {
  param: string
  value?: number
  text?: string
}

export interface PresetFile {
  name: string
  path: string
  folder?: string
  scope: 'user' | 'shared'
}

export interface PluginPresets {
  factory: string[]
  files: PresetFile[]
}

/** A running installed plug-in's state and live numbers (an effect's `hosted` in `fx.status`). */
export interface HostedStatus {
  state: 'starting' | 'running' | 'crashed' | 'failed'
  loaded?: {
    description: PluginDescription
    latency: number
    hasEditor: boolean
    paramCount: number
    layout: string
    probe: {
      blocks: number
      averagePercent: number
      peakPercent: number
      allocations: number | null
    }
  }
  message?: string
  crashes?: number
  restarting?: boolean
  format: 'vst3' | 'clap'
  name: string
  vendor: string
  editorOpen: boolean
  pluginCpu: number
  pluginCpuPeak: number
  lateBlocks: number
  blocks: number
  allocations: number | null
  /** Samples. */
  latency: number
}
