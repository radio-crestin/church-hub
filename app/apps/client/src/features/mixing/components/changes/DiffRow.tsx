import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ParamName } from './ParamName'
import { broadcastChangeText } from '../../broadcast/utils/broadcastChangeText'
import { ChangePictureSlot } from '../../shown/components/ChangePictureSlot'
import { PictureToggle } from '../../shown/components/PictureToggle'
import type { PictureSpec } from '../../shown/types'
import type { MixDiffEntry, MixState } from '../../types'
import { consoleValueText } from '../../utils/consoleValueText'
import { mixValueText } from '../../utils/mixValueText'
import { targetLabel } from '../../utils/targetLabel'

interface DiffRowProps {
  entry: MixDiffEntry
  mix: MixState | undefined
  selected: boolean
  onSelect: (() => void) | null
  /** The control it differs on, drawn before → after when the row is opened. */
  picture?: PictureSpec
}

/** One parameter that differs: what, from → to, and how many changes took it there; setup (routing, +48V) says so, as a restore leaves it unless asked. */
export function DiffRow({
  entry,
  mix,
  selected,
  onSelect,
  picture,
}: DiffRowProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const broadcast =
    entry.target.kind === 'broadcast'
      ? broadcastChangeText(entry.param, entry.before, entry.after, t)
      : null
  const valueText = (value: MixDiffEntry['before']) =>
    consoleValueText(entry.param, value, mix, t) ??
    mixValueText(entry.param, value, t)
  const body = (
    <>
      <span className="min-w-0 flex-1 truncate text-sm text-fg">
        {targetLabel(entry.target, mix, t)}
        <span className="text-fg-hint">
          {' '}
          · <ParamName target={entry.target} param={entry.param} />
        </span>
        {entry.setup && (
          <span
            className="text-fg-hint"
            data-tooltip={t('scenes.setupRowHint')}
            data-testid="mixing-diff-setup"
          >
            {' · '}
            {t(`scenes.setupKinds.${entry.setup}`)}
          </span>
        )}
      </span>
      <span className="shrink-0 text-xs tabular-nums text-fg-label">
        {broadcast?.before ?? valueText(entry.before)} →{' '}
        {broadcast?.after ?? valueText(entry.after)}
        {entry.count > 1 && (
          <span className="text-fg-hint">
            {' · '}
            {t('timeline.changesCount', { count: entry.count })}
          </span>
        )}
      </span>
    </>
  )
  const className = `-mx-1 flex min-h-9 w-[calc(100%+0.5rem)] items-center gap-3 rounded-md px-1 text-left max-md:min-h-11 ${selected ? 'bg-selected' : ''}`
  const row = onSelect ? (
    <button
      type="button"
      onClick={onSelect}
      className={`${className} hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus`}
    >
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  )
  if (!picture) return <li data-testid="mixing-diff-row">{row}</li>
  return (
    <li data-testid="mixing-diff-row">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">{row}</div>
        <PictureToggle
          isOpen={isOpen}
          name={targetLabel(entry.target, mix, t)}
          onToggle={() => setIsOpen((open) => !open)}
          testId="mixing-diff-row-picture"
        />
      </div>
      {isOpen && <ChangePictureSlot spec={picture} mix={mix} />}
    </li>
  )
}
