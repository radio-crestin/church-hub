import { useTranslation } from 'react-i18next'

import { ParamSwitch } from './ParamSwitch'
import type { ParamWrite } from './paramWrite'
import {
  byAddress,
  useConsoleSection,
} from '../../routing-fx/hooks/useConsoleSection'

interface StereoLinkSwitchProps {
  /** A channel's or a bus's link: the console keeps them per odd/even pair. */
  kind: 'channel' | 'bus'
  number: number
  disabled?: boolean
  onWrite: ParamWrite
}

/** Links a channel or bus with its odd/even partner into a stereo pair (`/config/chlink/1-2`), a setting of the console's own. */
export function StereoLinkSwitch({
  kind,
  number,
  disabled,
  onWrite,
}: StereoLinkSwitchProps) {
  const { t } = useTranslation('mixing')
  const section = kind === 'channel' ? 'config/chlink' : 'config/buslink'
  const links = useConsoleSection([section])
  const odd = number % 2 === 1 ? number : number - 1
  const link = byAddress(links.data, `/${section}/${odd}-${odd + 1}`)
  if (!link) return null
  const partner = number === odd ? odd + 1 : odd
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-xs text-fg-label">
        {t('detail.setup.link')}
      </span>
      <ParamSwitch
        info={link}
        disabled={disabled}
        onWrite={onWrite}
        text={t(`detail.setup.linkWith.${kind}`, { number: partner })}
      />
    </div>
  )
}
