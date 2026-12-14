import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import type { MixState, MixTarget, MixValue } from '../../types'
import { consoleValue } from '../../utils/consoleValue'
import { stripNumberLabel } from '../../utils/stripNumberLabel'
import { stripTarget } from '../../utils/stripTarget'

interface AddSettingRowProps {
  mix: MixState
  onAdd: (value: MixValue) => void
}

/** Adds a strip's fader or mute to a mix, starting from what the mixer has now. */
export function AddSettingRow({ mix, onAdd }: AddSettingRowProps) {
  const { t } = useTranslation('mixing')
  const strips = [...mix.channels, ...mix.buses, mix.main]
  const [stripId, setStripId] = useState(strips[0]?.id ?? '')
  const [param, setParam] = useState<MixValue['param']>('level')

  const add = () => {
    const strip = strips.find((candidate) => candidate.id === stripId)
    if (!strip) return
    const target: MixTarget = stripTarget(strip)
    const draft = { target, param, value: param === 'on' } as MixValue
    const now = consoleValue(draft, mix)
    onAdd({ ...draft, value: now ?? (param === 'on' ? true : 0) } as MixValue)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 pt-2">
      <div className="min-w-40 flex-1">
        <NativeSelect
          id="mixing-add-setting-strip"
          value={stripId}
          onChange={setStripId}
          options={strips.map((strip) => {
            const place = stripNumberLabel(strip, t)
            return {
              value: strip.id,
              label:
                strip.name && strip.name !== place
                  ? `${strip.name} (${place})`
                  : place,
            }
          })}
        />
      </div>
      <div className="w-32">
        <NativeSelect
          id="mixing-add-setting-param"
          value={param}
          onChange={setParam}
          options={[
            { value: 'level', label: t('changes.param.level') },
            { value: 'on', label: t('changes.param.on') },
          ]}
        />
      </div>
      <Button variant="secondary" size="sm" className="h-9" onClick={add}>
        <Plus strokeWidth={1.75} className="h-3.5 w-3.5" />
        {t('mixes.addSetting')}
      </Button>
    </div>
  )
}
