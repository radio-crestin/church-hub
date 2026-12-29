import { useEffect } from 'react'

import { createLogger } from '~/utils/logger'
import { followSharedStorage } from '~/utils/sharedStorage'

const logger = createLogger('app:windows')

/** This window keeps what the device remembers as the app's other windows have it. */
export function useSharedStorage(): void {
  useEffect(() => {
    followSharedStorage().catch((error) =>
      logger.error('Following the other windows failed', error),
    )
  }, [])
}
