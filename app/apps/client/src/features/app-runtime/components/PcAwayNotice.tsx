import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import { ConnectingActions } from '~/features/phone-accounts'
import { ReconnectToPc } from './ReconnectToPc'
import { getAppRuntime } from '../service/appRuntime'
import { usePcSearch } from '../service/pcSearch'

/**
 * The app is open and its church computer doesn't answer: this device keeps
 * no copy of the church, so the pages wait. It says so, tries again when
 * asked, and on a phone leads to its other accounts. Gone once the computer
 * answers.
 */
export function PcAwayNotice() {
  const { t } = useTranslation('common')
  const search = usePcSearch()
  if (search !== 'notFound' || getAppRuntime() !== 'churchPc') return null
  return (
    <div
      data-testid="church-pc-away"
      role="status"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[60] mx-auto flex max-w-md flex-col gap-3 rounded-xl border border-line bg-panel p-4 shadow-popover"
    >
      <div className="text-sm">
        <p className="font-semibold text-fg">{t('churchPc.away.title')}</p>
        <p className="mt-1 text-fg-label">{t('churchPc.away.body')}</p>
      </div>
      <div className="flex flex-col items-start gap-2">
        <ReconnectToPc size="sm" />
      </div>
      {isMobile() && <ConnectingActions />}
    </div>
  )
}
