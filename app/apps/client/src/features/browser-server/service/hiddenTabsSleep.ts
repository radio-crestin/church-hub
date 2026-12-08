/**
 * Whether this browser puts a tab in the background to sleep, the server
 * it runs with it: phones and tablets do. iOS suspends a hidden tab, often
 * without a word (WebKit bugs 207256, 205942), and it keeps its locks and
 * its files; Android freezes background tabs. There the server moves to
 * the tab the user looks at.
 */
export const hiddenTabsSleep = () => {
  const agent = navigator.userAgent
  // iPadOS asks for desktop pages: a Mac with a touch screen.
  const iPad = /Macintosh/.test(agent) && navigator.maxTouchPoints > 1
  return /Android|iPhone|iPad|iPod/.test(agent) || iPad
}
