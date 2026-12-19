import { useTranslation } from 'react-i18next'

import { useFxParamInfo } from '../../hooks/useFxParamInfo'
import { fxParamName } from '../../routing-fx/effects/fxParamName'
import type { MixTarget } from '../../types'
import { paramLabel } from '../../utils/paramLabel'

interface ParamNameProps {
  target: MixTarget
  param: string
}

/** A parameter's name in a change, a lock or a diff: an effect's setting by the effect in its slot ("Decay"). */
export function ParamName({ target, param }: ParamNameProps) {
  const { t } = useTranslation('mixing')
  const fx = useFxParamInfo(target, param)
  return <>{fx ? fxParamName(fx.description) : paramLabel(param, t)}</>
}
