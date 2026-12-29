import { useTranslation } from 'react-i18next'

import { broadcastParamName } from '../../broadcast/utils/broadcastParamName'
import { useFxParamInfo } from '../../hooks/useFxParamInfo'
import { fxParamName } from '../../routing-fx/effects/fxParamName'
import type { MixTarget } from '../../types'
import { type NamedParam, namedParamLabel } from '../../utils/namedParamLabel'

interface ParamNameProps extends NamedParam {
  target: MixTarget
}

/** A parameter's name in a change or a diff: an effect's setting by the effect in its slot ("Decay"), a broadcast mix's by its own names ("Send to Room"). */
export function ParamName({ target, param, setting, values }: ParamNameProps) {
  const { t } = useTranslation('mixing')
  const fx = useFxParamInfo(target, param)
  if (target.kind === 'broadcast') return <>{broadcastParamName(param, t)}</>
  if (target.kind === 'mixer') return <>{t(`mixers.changes.param.${param}`)}</>
  // The log's own name for it is what it was then; the slot may hold another effect now.
  return (
    <>
      {fx && !setting
        ? fxParamName(fx.description)
        : namedParamLabel({ param, setting, values }, t)}
    </>
  )
}
