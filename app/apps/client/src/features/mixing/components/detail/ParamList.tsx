import { ParamControl } from './ParamControl'
import type { ParamWrite } from './paramWrite'
import type { MixParamInfo } from '../../types'

interface ParamListProps {
  params: MixParamInfo[]
  disabled?: boolean
  onWrite: ParamWrite
  /** A name per parameter when its own isn't enough (a send's bus). */
  labelOf?: (info: MixParamInfo) => string | undefined
}

/** Every parameter of a device, as the console lists them: "Show every parameter". */
export function ParamList({
  params,
  disabled,
  onWrite,
  labelOf,
}: ParamListProps) {
  return (
    <div className="flex flex-wrap content-start items-start gap-x-2 gap-y-3">
      {params.map((info) => (
        <ParamControl
          key={info.address}
          info={info}
          disabled={disabled}
          onWrite={onWrite}
          label={labelOf?.(info)}
        />
      ))}
    </div>
  )
}
