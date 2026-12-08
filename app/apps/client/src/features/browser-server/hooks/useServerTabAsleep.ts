import { useSyncExternalStore } from 'react'

import {
  isServerTabAsleep,
  subscribeServerTabAsleep,
} from '../service/serverTabAsleep'

/** Whether the tab running this page's server stopped answering. */
export const useServerTabAsleep = () =>
  useSyncExternalStore(subscribeServerTabAsleep, isServerTabAsleep)
