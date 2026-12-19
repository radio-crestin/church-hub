import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMixState } from '../../../hooks/useMixState'
import { ChangePictureSlot } from '../../../shown/components/ChangePictureSlot'
import { PictureToggle } from '../../../shown/components/PictureToggle'
import type { PictureSpec } from '../../../shown/types'
import { pictureSpecs } from '../../../shown/utils/pictureSpecs'
import type { MixState, MixValue } from '../../../types'
import { mixTargetKey } from '../../../utils/mixValueKey'
import { targetLabel } from '../../../utils/targetLabel'

interface ProposalPicturesProps {
  changes: MixValue[]
}

/** A waiting proposal's controls on the connected console, each drawn as it is now → as proposed, when opened. */
export function ProposalPictures({ changes }: ProposalPicturesProps) {
  const mix = useMixState(true).data
  const specs = [
    ...pictureSpecs(
      changes.map((change, index) => ({
        id: String(index),
        target: change.target,
        param: change.param,
        after: change.value,
      })),
    ).values(),
  ]
  if (specs.length === 0) return null
  return (
    <ul className="flex flex-col" data-testid="mixing-proposal-pictures">
      {specs.map((spec) => (
        <ProposalPicture
          key={`${mixTargetKey(spec.target)}|${spec.section}`}
          spec={spec}
          mix={mix}
        />
      ))}
    </ul>
  )
}

function ProposalPicture({
  spec,
  mix,
}: {
  spec: PictureSpec
  mix: MixState | undefined
}) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const name = targetLabel(spec.target, mix, t)
  const kind = t(
    `shown.kinds.${spec.section === 'eq' ? 'eq-curve' : spec.section}`,
  )
  return (
    <li>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-fg-label">
          {name} · {kind}
        </p>
        <PictureToggle
          isOpen={isOpen}
          name={name}
          onToggle={() => setIsOpen((open) => !open)}
          testId="mixing-proposal-picture"
        />
      </div>
      {isOpen && <ChangePictureSlot spec={spec} mix={mix} />}
    </li>
  )
}
