import { HeadphoneOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { useClearSolo } from '../../hooks/useClearSolo'
import { useConsoleSection } from '../../routing-fx/hooks/useConsoleSection'

const SECTION = ['-stat/solo'] as const

/** The console's Clear solo, shown only while a solo is on (`/-stat/solo`). */
export function ClearSoloButton({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation('mixing')
  const { data } = useConsoleSection(SECTION)
  const clear = useClearSolo()
  const soloOn = data?.find((info) => info.address === '/-stat/solo')?.value
  if (soloOn !== true) return null
  return (
    <button
      type="button"
      data-tooltip={t('mixer.clearSoloInfo')}
      disabled={disabled || clear.isPending}
      onClick={() => clear.mutate()}
      data-testid="mixing-clear-solo"
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-field px-3 text-sm font-medium text-fg transition-colors pointer-coarse:h-11 enabled:hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
    >
      <HeadphoneOff strokeWidth={1.5} className="h-4 w-4" />
      <span className={PHONE_BAR_LABEL}>{t('mixer.clearSolo')}</span>
    </button>
  )
}
