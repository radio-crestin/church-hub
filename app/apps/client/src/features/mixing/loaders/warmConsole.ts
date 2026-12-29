import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { mixingStatusQuery } from '../hooks/useMixingStatus'
import { mixStateQuery } from '../service/mixStateQuery'

/** The console's strips, once its connection says it answers. */
export async function warmConsole() {
  const status = await cacheQuery(mixingStatusQuery())
  if (status?.state === 'connected')
    await cacheQuery(mixStateQuery(status.console))
}
