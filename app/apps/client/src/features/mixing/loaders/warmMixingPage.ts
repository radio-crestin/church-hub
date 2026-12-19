import { hasChurchPc } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import { mixingStatusQuery } from '../hooks/useMixingStatus'
import { mixStateQuery } from '../hooks/useMixState'

/** The console's strips, once its connection says it answers. */
async function warmConsole() {
  const status = await cacheQuery(mixingStatusQuery())
  if (status?.state === 'connected') await cacheQuery(mixStateQuery())
}

/** Mixing's first screen: its texts (not the shell's) and the console. */
export function warmMixingPage(): Promise<void> {
  return warmFirstScreen([
    i18n.loadNamespaces('mixing'),
    ...(hasChurchPc() ? [warmConsole()] : []),
  ])
}
