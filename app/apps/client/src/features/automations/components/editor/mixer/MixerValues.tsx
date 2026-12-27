import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MixStrip, MixValue } from '~/features/mixing/types'
import { mixTargetKey } from '~/features/mixing/utils/mixValueKey'
import { stripTarget } from '~/features/mixing/utils/stripTarget'
import { Button } from '~/ui/button'
import { MixerChoice } from './MixerChoice'
import { OtherSettings } from './OtherSettings'
import { StripRow } from './StripRow'
import type { Draft } from '../../../draft/types'
import { useEditedMixer } from '../../../hooks/useEditedMixer'
import { useSentences } from '../../../hooks/useSentences'
import { shownStrips } from '../../../utils/shownStrips'
import { withValue } from '../../../utils/values'
import { SettingPicker } from '../picker/SettingPicker'

interface MixerValuesProps {
  draft: Draft
  onChange: (part: Partial<Draft>) => void
}

/** A strip's mute and volume as the mixer has them now, on top of what the draft sets. */
const asItIsNow = (values: MixValue[], strip: MixStrip) => {
  const target = stripTarget(strip)
  return withValue(
    withValue(values, { target, param: 'on', value: strip.on }),
    { target, param: 'level', value: Math.round(strip.level * 10) / 10 },
  )
}

/** What an automation sets on its mixer: each channel's mute and volume, and any other setting. */
export function MixerValues({ draft, onChange }: MixerValuesProps) {
  const { t } = useTranslation('automations')
  const { mixer: ref, values } = draft
  const [everyChannel, setEveryChannel] = useState(false)
  const mixer = useEditedMixer(ref)
  const context = useSentences()(ref)
  const strips = shownStrips(mixer.strips, values, everyChannel)
  const channels = mixer.strips.filter(({ kind }) => kind === 'channel')
  const named = channels.filter(({ name }) => name.trim() !== '')

  const rows = new Set(strips.map((strip) => mixTargetKey(stripTarget(strip))))
  const others = values.filter(
    ({ target, param }) =>
      (param !== 'on' && param !== 'level') || !rows.has(mixTargetKey(target)),
  )
  const change = (next: MixValue[]) => onChange({ values: next })

  return (
    <div className="flex flex-col gap-3 border-line not-first:border-t not-first:pt-3">
      <MixerChoice mixer={ref} onChange={(next) => onChange({ mixer: next })} />
      {!mixer.connected && (
        <p className="text-sm text-fg-hint">{t('editor.do.notConnected')}</p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <h3 className="mr-auto text-sm text-fg-label">
          {t('editor.do.channels')}
        </h3>
        {named.length > 0 && named.length < channels.length && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEveryChannel(!everyChannel)}
          >
            {t(everyChannel ? 'editor.do.showNamed' : 'editor.do.showAll')}
          </Button>
        )}
        {mixer.connected && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => change(strips.reduce(asItIsNow, values))}
            data-testid="automation-capture"
          >
            {t('editor.do.capture')}
          </Button>
        )}
      </div>
      <ul>
        {strips.map((strip) => (
          <StripRow
            key={strip.id}
            strip={strip}
            values={values}
            onChange={change}
          />
        ))}
      </ul>
      <OtherSettings
        others={others}
        values={values}
        context={context}
        onChange={change}
      />
      {mixer.connected && (
        <SettingPicker
          mixer={mixer}
          onAdd={(value) => change(withValue(values, value))}
        />
      )}
    </div>
  )
}
