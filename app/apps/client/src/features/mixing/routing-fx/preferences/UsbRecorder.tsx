import { Circle, FastForward, Pause, Play, Rewind, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ParamWrite } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'

interface UsbRecorderProps {
  state: MixParamInfo
  file: MixParamInfo | undefined
  elapsed: MixParamInfo | undefined
  disabled?: boolean
  onWrite: ParamWrite
}

/** The transport's buttons in X AIR Edit's Recorder order, each with the state it sends. */
const BUTTONS = [
  { state: 'REW', key: 'rewind', Icon: Rewind },
  { state: 'STOP', key: 'stop', Icon: Square },
  { state: 'PLAY', key: 'play', Icon: Play },
  { state: 'PPAUSE', key: 'pause', Icon: Pause },
  { state: 'REC', key: 'record', Icon: Circle },
  { state: 'FF', key: 'forward', Icon: FastForward },
] as const

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** The XR12's and XR16's USB stick recorder (/-stat/tape): its transport, file and time. */
export function UsbRecorder({
  state,
  file,
  elapsed,
  disabled,
  onWrite,
}: UsbRecorderProps) {
  const { t } = useTranslation('mixing')
  const seconds = typeof elapsed?.value === 'number' ? elapsed.value : null
  return (
    <div className="flex flex-col gap-2" data-testid="mixing-usb-recorder">
      <div className="flex gap-1">
        {BUTTONS.map(({ state: next, key, Icon }) => {
          const on =
            state.value === next ||
            (next === 'PPAUSE' && state.value === 'RPAUSE')
          return (
            <button
              key={next}
              type="button"
              aria-pressed={on}
              aria-label={t(`routingFx.preferences.recorder.${key}`)}
              title={t(`routingFx.preferences.recorder.${key}`)}
              disabled={disabled}
              onClick={() =>
                onWrite(
                  state,
                  next === 'PPAUSE' && state.value === 'REC' ? 'RPAUSE' : next,
                )
              }
              data-testid={`mixing-usb-recorder-${key}`}
              className={`grid h-8 w-10 place-items-center rounded-lg transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${
                on
                  ? next === 'REC'
                    ? 'bg-danger-fill text-white'
                    : 'bg-fg text-app'
                  : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              <Icon size={16} strokeWidth={1.5} />
            </button>
          )
        })}
      </div>
      <p className="truncate text-xs text-fg-hint tabular-nums">
        {[
          typeof file?.value === 'string' && file.value
            ? file.value
            : t('routingFx.preferences.recorder.noFile'),
          seconds !== null && seconds >= 0 ? clock(seconds) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </div>
  )
}
