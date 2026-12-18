import type { PlanText } from '../../planText/planText'
import type { IrSnr, MeasurementResults } from '../store/types'

/** How measure_analyze reads the captures. */
export interface AnalyzeOptions {
  smoothing: '1/3' | '1/6' | '1/12' | '1/24'
  maxPeqBands: number
  targetCurve: 'flat' | 'house'
  crossoverHz?: number
  transitionHz?: number
}

/** A problem the analysis (or Church Hub after it) found, for the summary. */
export interface AnalysisProblem {
  severity: string
  kind: string
  message: string
}

/** results.json with the parts the alignment check reads. */
export type AnalysisResults = MeasurementResults & {
  alignment?: {
    delays?: Record<string, number>
    reliable?: boolean
    unreliableBecause?: string[]
    unreliableTexts?: PlanText[]
  }
  speakers: Record<
    string,
    {
      name?: string
      polarity?: { confidence?: number }
      problems?: { kind?: string }[]
      /** Per mic position; irSnrDb as the analysis read it from the IR when the capture had none. */
      positions?: Record<string, { irSnrDb?: IrSnr }>
    }
  >
  problems?: AnalysisProblem[]
  summary?: string
}

/** One speaker's predicted early reflection, as acoustics.predict gives it. */
export interface PredictedReflection {
  surface: string | null
  predictedLevelDb: number
  reflectionPoints: { x: number; y: number; z: number }[]
}

/** One room mode, as acoustics.predict lists it. */
export interface PredictedMode {
  freqHz: number
  label?: string
  [key: string]: unknown
}

/** acoustics.predict's answer, with the parts Church Hub reads typed. */
export interface Prediction {
  modes: PredictedMode[]
  speakers: Record<
    string,
    { name: string; reflections?: PredictedReflection[] }
  >
  [key: string]: unknown
}
