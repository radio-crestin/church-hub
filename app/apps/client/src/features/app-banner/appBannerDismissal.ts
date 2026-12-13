const DISMISSED_KEY = 'church-hub-app-banner-dismissed'

/** Whether this browser closed the "Open in the app" banner: it never shows again. */
export const isAppBannerDismissed = () =>
  localStorage.getItem(DISMISSED_KEY) === '1'

export const dismissAppBanner = () => localStorage.setItem(DISMISSED_KEY, '1')
