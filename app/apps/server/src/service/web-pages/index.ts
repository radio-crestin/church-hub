export { canReachSite } from './canReachSite'
export { openQuickPage } from './openQuickPage'
export {
  closeWebPage,
  findOpenWebPage,
  listWebPages,
  moveWebPage,
  openWebPage,
  setWebPageSection,
  setWebPageZoom,
  startMove,
  streamForScreens,
} from './openWebPages'
export { parseTypedAddress } from './parseTypedAddress'
export { parseWebPageAddress } from './parseWebPageAddress'
export { parseWebPageSection } from './parseWebPageSection'
export { isShellLinked, isShellToken } from './shellLink'
export type { WebPage, WebPageConfig, WebPageError } from './types'
export { forgetWebPage, getUsedWebPages, rememberWebPage } from './usedWebPages'
export {
  isWaitingToShow,
  isWebPageOnScreens,
  muteWebPage,
  showWebPage,
  showWebPageItem,
  startWebPages,
  takeOffAndClose,
  turnWebPageVolume,
} from './webPagesOnScreens'
