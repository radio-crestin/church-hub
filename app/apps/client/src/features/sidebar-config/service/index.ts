export { openPageInBrowserWindow } from './pageBrowserWindow'
export {
  closePageWindow,
  focusPageWindow,
  getPageWindow,
  openInBrowserTab,
  openPageInNativeWindow,
} from './pageWindowManager'
export {
  generateCustomPageId,
  getCustomPagePermission,
  getSidebarConfiguration,
  saveSidebarConfiguration,
} from './sidebarConfig'
export {
  hideAllCustomPageWebviews,
  hideCurrentWebview,
} from './webviewManager'
export {
  openAskedWindows,
  openLastingWindow,
  reopenWindowsLeftOpen,
} from './windowsLeftOpen'
