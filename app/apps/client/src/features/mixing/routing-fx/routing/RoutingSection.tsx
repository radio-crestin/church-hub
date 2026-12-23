import { Cable } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page'
import { RoutingGroup } from './RoutingGroup'
import { RoutingRow } from './RoutingRow'
import { usedByLines } from './usedByLines'
import { useRoutingUsers } from './useRoutingUsers'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { byAddress, useConsoleSection } from '../hooks/useConsoleSection'
import { useConsoleSectionWrite } from '../hooks/useConsoleSectionWrite'

const SECTIONS = ['routing'] as const
const pad2 = (n: number) => String(n).padStart(2, '0')
const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/**
 * The outs an X Air model has: XR18, MR18 and X18 six aux outs, Ultranet
 * and an 18-channel USB interface; XR16 four aux outs, XR12 two, and
 * neither has Ultranet or the USB interface (they record to a USB stick).
 */
function outsOf(model: string | undefined) {
  const small = /12|16/.test(model ?? '')
  return {
    aux: model?.includes('12') ? 2 : model?.includes('16') ? 4 : 6,
    ultranet: small ? 0 : 16,
    usb: small ? 0 : 18,
  }
}

/**
 * In/Out: what each of the console's outs carries (main and phones, aux,
 * Ultranet, the USB sends to the computer) and where it taps its source,
 * with who in Church Hub relies on it (a monitor, Host FX, a recording, a
 * room's speaker), so a change that would break one says so before it is
 * made. A channel's own input is set on its strip (Detail › Setup).
 */
export function RoutingSection() {
  const { t } = useTranslation('mixing')
  const { status, mix, canSetup } = useMixingConsole()
  const routing = useConsoleSection(SECTIONS)
  const onWrite = useConsoleSectionWrite(SECTIONS)
  const users = useRoutingUsers()

  if (status?.console?.kind !== 'xair') {
    return (
      <EmptyState
        icon={Cable}
        title={t('routingFx.routing.onlyXair')}
        panel
        testId="mixing-routing-not-xair"
      />
    )
  }
  if (routing.isError) {
    return (
      <MixingNotice testId="mixing-routing-error">
        {t('detail.unavailable')}
      </MixingNotice>
    )
  }
  const outs = outsOf(status.console.model)
  const param = (address: string) => byAddress(routing.data, address)
  const row = (name: string, base: string, main = false) => (
    <RoutingRow
      key={base}
      name={name}
      source={param(main ? base : `${base}/src`)}
      tap={main ? undefined : param(`${base}/pos`)}
      main={main}
      usedBy={usedByLines(users.data, base, t)}
      mix={mix}
      disabled={!canSetup || routing.isLoading}
      onWrite={onWrite}
    />
  )

  return (
    <div data-testid="mixing-routing" className="flex flex-col gap-4">
      <RoutingGroup
        title={t('routingFx.routing.main')}
        description={t('routingFx.routing.mainHelp')}
        testId="mixing-routing-main"
      >
        {row(t('routingFx.routing.mainOut'), '/routing/main/01', true)}
        {row(t('routingFx.routing.phones'), '/routing/main/02', true)}
      </RoutingGroup>
      <RoutingGroup
        title={t('routingFx.routing.aux')}
        description={t('routingFx.routing.auxHelp')}
        testId="mixing-routing-aux"
      >
        {range(outs.aux).map((n) =>
          row(t('routingFx.routing.auxOut', { n }), `/routing/aux/${pad2(n)}`),
        )}
      </RoutingGroup>
      {outs.ultranet > 0 && (
        <RoutingGroup
          title={t('routingFx.routing.ultranet')}
          description={t('routingFx.routing.ultranetHelp')}
          testId="mixing-routing-ultranet"
        >
          {range(outs.ultranet).map((n) =>
            row(
              t('routingFx.routing.ultranetOut', { n }),
              `/routing/p16/${pad2(n)}`,
            ),
          )}
        </RoutingGroup>
      )}
      {outs.usb > 0 && (
        <RoutingGroup
          title={t('routingFx.routing.usb')}
          description={t('routingFx.routing.usbHelp')}
          testId="mixing-routing-usb"
        >
          {range(outs.usb).map((n) =>
            row(
              t('routingFx.routing.usbOut', { n }),
              `/routing/usb/${pad2(n)}`,
            ),
          )}
        </RoutingGroup>
      )}
    </div>
  )
}
