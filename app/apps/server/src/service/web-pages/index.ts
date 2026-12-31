export { canReachSite } from './canReachSite'
export {
  closeWebPage,
  findOpenWebPage,
  listWebPages,
  moveWebPage,
  openWebPage,
  setWebPageZoom,
  startMove,
} from './openWebPages'
export { parseWebPageAddress } from './parseWebPageAddress'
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
