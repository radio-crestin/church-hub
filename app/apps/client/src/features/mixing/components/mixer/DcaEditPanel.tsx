import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { InlinePanel } from '../../recordings/components/InlinePanel'
import type { MixStrip, MixValue } from '../../types'
import {
  CONSOLE_COLOR_TOKENS,
  parseConsoleColor,
} from '../../utils/consoleColors'

interface DcaEditPanelProps {
  dca: MixStrip
  disabled?: boolean
  onWrite: (value: MixValue) => void
  onClose: () => void
}

/** What a console takes as a strip's name: twelve characters. */
const NAME_LENGTH = 12

/**
 * A DCA's name and colour on the console, under the desk's header (a bottom
 * sheet on a phone). The name is sent when it is left or Enter is pressed;
 * the colour shows on the console's scribble strip, never on Church Hub's
 * grey strips.
 */
export function DcaEditPanel({
  dca,
  disabled,
  onWrite,
  onClose,
}: DcaEditPanelProps) {
  const { t } = useTranslation('mixing')
  const [name, setName] = useState(dca.name)
  const target = { kind: 'dca' as const, number: dca.number }
  const label = dca.name || t('strip.dca', { number: dca.number })
  const commitName = () => {
    const next = name.trim().slice(0, NAME_LENGTH)
    if (next !== dca.name) onWrite({ target, param: 'name', value: next })
  }
  const colorLabel = (token: string) => {
    const { color, inverted } = parseConsoleColor(token)
    const named = t(`mixer.dca.colors.${color}`)
    return inverted ? t('mixer.dca.inverted', { color: named }) : named
  }

  return (
    <InlinePanel
      title={t('mixer.dca.title', { name: label })}
      onClose={onClose}
      testId="mixing-dca-edit"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-fg-label">{t('mixer.dca.name')}</span>
          <Input
            value={name}
            maxLength={NAME_LENGTH}
            disabled={disabled}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitName()
            }}
            data-testid="mixing-dca-edit-name"
          />
        </label>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="mixing-dca-edit-color"
            className="text-sm text-fg-label"
          >
            {t('mixer.dca.color')}
          </label>
          <NativeSelect
            id="mixing-dca-edit-color"
            value={dca.color}
            options={CONSOLE_COLOR_TOKENS.map((token) => ({
              value: token,
              label: colorLabel(token),
            }))}
            disabled={disabled}
            onChange={(value) => onWrite({ target, param: 'color', value })}
            testId="mixing-dca-edit-color"
          />
        </div>
      </div>
      <p className="text-xs text-fg-hint">{t('mixer.dca.colorHint')}</p>
    </InlinePanel>
  )
}
