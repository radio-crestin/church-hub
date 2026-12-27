import { useTranslation } from 'react-i18next'

import { useMixers } from '~/features/mixing/mixers/hooks/useMixers'
import type { MixerRef } from '../../../types'
import { Tile } from '../Tile'

interface MixerChoiceProps {
  mixer: MixerRef | null
  onChange: (mixer: MixerRef | null) => void
}

/** Which mixer the automation is for: one of the church's, or whichever is connected. */
export function MixerChoice({ mixer, onChange }: MixerChoiceProps) {
  const { t } = useTranslation('automations')
  const { data: mixers = [] } = useMixers()
  // The virtual mixer's sound isn't reached by automations yet.
  const consoles = mixers.filter(({ kind }) => kind === 'console')
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-fg-label">{t('editor.do.whichMixer')}</p>
      <div className="flex flex-wrap gap-2">
        {consoles.map(({ kind, id, name, connected }) => (
          <Tile
            key={id}
            label={name ?? id}
            hint={t(connected ? 'editor.do.mixerOn' : 'editor.do.mixerOff')}
            chosen={mixer?.id === id}
            onClick={() => onChange({ kind, id })}
            testId={`automation-mixer-${id}`}
          />
        ))}
        <Tile
          label={t('editor.do.anyMixer')}
          hint={t('editor.do.anyMixerHint')}
          chosen={mixer === null}
          onClick={() => onChange(null)}
          testId="automation-mixer-any"
        />
      </div>
    </div>
  )
}
