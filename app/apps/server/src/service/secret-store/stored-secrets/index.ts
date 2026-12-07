/** Sealing what a database already holds: at every open, and its copies. */

/** Taking them out of a copy that leaves this computer, and back after. */
export { dismissResetFeature } from './resetFeatures'
export { sealDatabaseSecrets } from './sealDatabaseSecrets'
export { sealLegacyCopies } from './sealLegacyCopies'
export { SECRET_COLUMNS } from './secretColumns'
export { stripSecrets } from './stripSecrets'
