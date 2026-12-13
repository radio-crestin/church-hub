import { startAppOn } from './startAppOn'

/**
 * From a page that needs no church computer to the app's home: the app
 * starts over there, connecting (or asking to pair) as it always does.
 */
export const leaveToApp = () => startAppOn('/')
