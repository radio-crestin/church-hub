import { isWebApp } from '~/config'
import { pageChurch } from '~/features/public-app/service/pageChurch'

/**
 * Whether addresses name the church's items as every device knows them,
 * never by this database's own ids: on the web app and a joined phone,
 * whose page stays the same as they move between the church computer and
 * their own copy. A computer's addresses are its own.
 */
export const keepsAddresses = () => isWebApp || pageChurch() !== null
