import sqliteWasmUrl from '@sqlite.org/sqlite-wasm/sqlite3.wasm?url'

import { createLogger } from '~/utils/logger'

const logger = createLogger('browser-server')

/**
 * Downloads sqlite-wasm beside the server worker's own script rather than
 * after it: the worker asks for it only once that script runs, a round
 * trip and a download later on a slow link. Its file is immutable, so the
 * worker finds it in the browser's HTTP cache.
 */
export function prefetchSqliteWasm(): void {
  fetch(sqliteWasmUrl, { credentials: 'same-origin' })
    .then((response) => response.arrayBuffer())
    .catch((error) =>
      logger.warn(`sqlite-wasm was not downloaded ahead: ${error}`),
    )
}
