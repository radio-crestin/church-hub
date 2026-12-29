import { useTranslation } from 'react-i18next'

import { useMixState } from '../../../hooks/useMixState'
import { useHostFxValueText } from '../../../hostfx/hooks/useHostFxValueText'
import type { MixTarget, MixValue } from '../../../types'
import { changedValueText } from '../../../utils/changedValueText'
import { mixValueText } from '../../../utils/mixValueText'
import { namedParamLabel } from '../../../utils/namedParamLabel'
import { paramLabel } from '../../../utils/paramLabel'
import { targetLabel } from '../../../utils/targetLabel'

interface ProposalValuesProps {
  /** The values proposed: "Ch 3 · Level → -6 dB". */
  changes?: MixValue[]
  /** Or only the controls it is about: "Ch 3 · Mute". */
  controls?: { target: MixTarget; param: string | null }[]
  isConnected: boolean
  testId: string
}

/** What a proposal (or a highlight) touches, as quiet chips by the strips' names. */
export function ProposalValues({
  changes = [],
  controls = [],
  isConnected,
  testId,
}: ProposalValuesProps) {
  const { t } = useTranslation('mixing')
  const mix = useMixState(isConnected).data
  const hostFxText = useHostFxValueText(
    changes.some((c) => c.target.kind === 'hostfx'),
  )
  const valueText = (change: MixValue) => {
    const hostFx = hostFxText(change, change.value)
    return hostFx
      ? `${hostFx.param} → ${hostFx.value}`
      : `${namedParamLabel({ ...change, values: [change.value] }, t)} → ${change.setting ? changedValueText(change, change.value, mix, t) : mixValueText(change.param, change.value, t)}`
  }
  const items =
    changes.length > 0
      ? changes.map(
          (change) =>
            `${targetLabel(change.target, mix, t)} · ${valueText(change)}`,
        )
      : controls.map(
          (control) =>
            `${targetLabel(control.target, mix, t)}${control.param ? ` · ${paramLabel(control.param, t)}` : ''}`,
        )
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid={testId}>
      {items.map((item) => (
        <li
          key={item}
          className="rounded-md bg-field px-2 py-0.5 text-xs text-fg-label tabular-nums"
        >
          {item}
        </li>
      ))}
    </ul>
  )
}
