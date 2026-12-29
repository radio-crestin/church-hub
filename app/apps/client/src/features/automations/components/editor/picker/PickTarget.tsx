import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMixerTraits } from '~/features/mixing/hooks/useMixerTraits'
import type { MixStrip, MixTarget, StripKind } from '~/features/mixing/types'
import { stripNumberLabel } from '~/features/mixing/utils/stripNumberLabel'
import { stripTarget } from '~/features/mixing/utils/stripTarget'
import { Select } from '~/ui/select'
import type { Pick } from './picks'

/** With no mixer to ask: an X Air's effect slots. */
const EFFECTS = 4

interface PickTargetProps {
  pick: Pick
  strips: MixStrip[]
  onChange: (target: MixTarget) => void
}

/** Which channel, monitor, group or effect the setting is of. */
export function PickTarget({ pick, strips, onChange }: PickTargetProps) {
  const { t } = useTranslation(['automations', 'mixing'])
  const [chosen, setChosen] = useState<string | null>(null)
  const [monitor, setMonitor] = useState<number | null>(null)
  const effects = useMixerTraits()?.effects ?? EFFECTS

  const options = (kinds: StripKind[]) =>
    strips
      .filter(({ kind }) => kinds.includes(kind))
      .map((strip) => {
        const number = stripNumberLabel(strip, t)
        return {
          value: strip.id,
          label: strip.name || number,
          hint: strip.name ? number : undefined,
        }
      })
  const stripOf = (id: string | null) => strips.find((strip) => strip.id === id)

  if (pick.id === 'effects') {
    return (
      <Select
        aria-label={t('editor.picker.which')}
        placeholder={t('editor.picker.which')}
        value={chosen}
        options={Array.from({ length: effects }, (_, i) => ({
          value: String(i + 1),
          label: t('mixing:strip.fx', { number: i + 1 }),
        }))}
        onChange={(number) => {
          setChosen(number)
          onChange({ kind: 'fx', number: Number(number) })
        }}
        testId="automation-pick-target"
      />
    )
  }

  if (pick.id === 'hears') {
    const choose = (channelId: string | null, bus: number | null) => {
      setChosen(channelId)
      setMonitor(bus)
      const channel = stripOf(channelId)?.number
      if (channel !== undefined && bus !== null) {
        onChange({ kind: 'send', channel, bus })
      }
    }
    return (
      <>
        <Select
          aria-label={t('editor.picker.hearsWhat')}
          placeholder={t('editor.picker.hearsWhat')}
          value={chosen}
          options={options(['channel'])}
          onChange={(id) => choose(id, monitor)}
          testId="automation-pick-target"
        />
        <Select
          aria-label={t('editor.picker.hearsWhere')}
          placeholder={t('editor.picker.hearsWhere')}
          value={
            strips.find((s) => s.kind === 'bus' && s.number === monitor)?.id
          }
          options={options(['bus'])}
          onChange={(id) => choose(chosen, stripOf(id)?.number ?? null)}
          testId="automation-pick-monitor"
        />
      </>
    )
  }

  return (
    <Select
      aria-label={t('editor.picker.which')}
      placeholder={t('editor.picker.which')}
      value={chosen}
      options={options(pick.strips)}
      onChange={(id) => {
        const strip = stripOf(id)
        setChosen(id)
        if (strip) onChange(stripTarget(strip))
      }}
      testId="automation-pick-target"
    />
  )
}
