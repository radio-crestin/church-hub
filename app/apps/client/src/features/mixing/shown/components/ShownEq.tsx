import { BeforeLegend } from './BeforeLegend'
import { SpectrumUnderlay } from './SpectrumUnderlay'
import { EqCurve } from '../../components/detail/EqCurve'
import type { EqBand } from '../../utils/eqResponse'

interface ShownEqProps {
  bands: EqBand[]
  /** The curve it replaces, dashed behind. */
  before?: EqBand[]
  spectrum?: { f: number; db: number }[]
  /** What it shows, for screen readers. */
  label: string
}

/** The mixer's EQ curve as a picture: the new curve over the old one, a spectrum under both when there is one. */
export function ShownEq({ bands, before, spectrum, label }: ShownEqProps) {
  const hasBefore = before !== undefined && before.length > 0
  return (
    <div className="flex max-w-md flex-col gap-2" data-testid="shown-eq">
      <EqCurve
        bands={bands}
        before={before}
        label={label}
        testId="shown-eq-curve"
        underlay={spectrum && <SpectrumUnderlay points={spectrum} />}
      />
      {hasBefore && <BeforeLegend />}
    </div>
  )
}
