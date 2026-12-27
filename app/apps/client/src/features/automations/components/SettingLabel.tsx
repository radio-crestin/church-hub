import { useFxParamInfo } from '~/features/mixing/hooks/useFxParamInfo'
import { fxParamName } from '~/features/mixing/routing-fx/effects/fxParamName'
import { RichText } from './RichText'
import type { SettingRef } from '../types'
import { bold } from '../utils/bold'
import type { SentenceContext } from '../utils/sentenceContext'
import { settingLabel } from '../utils/settingLabel'

interface SettingLabelProps {
  setting: SettingRef
  context: SentenceContext
}

/** A mixer setting by its name, an effect's as the effect in the slot calls it: "Choir", "Effect 1 · Decay". */
export function SettingLabel({ setting, context }: SettingLabelProps) {
  // Only the connected mixer can say what is in its slot.
  const effect = useFxParamInfo(
    setting.target,
    context.mix ? setting.param : '',
  )
  const label = settingLabel(setting, context)
  return (
    <RichText
      text={bold(
        effect ? `${label} · ${fxParamName(effect.description)}` : label,
      )}
    />
  )
}
