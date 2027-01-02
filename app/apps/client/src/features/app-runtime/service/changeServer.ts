import { remountApp } from '~/features/startup/mountedApp'
import { queryClient } from '~/provider/QueryClientProvider'
import { keepPlace, restorePlace } from './keepPlace'
import { forgetServerState } from './serverChange'

/** The page as it was stays in view at most this long over the new one. */
const DRAWN_MS = 2000
const CHECK_MS = 50

/** The address names a page by the church's own ids; these only point at a row of one server. */
const ROWS_IN_ADDRESS = ['selectedSongId', 'screen']

function dropRowsFromAddress(): void {
  const address = new URL(window.location.href)
  for (const row of ROWS_IN_ADDRESS) address.searchParams.delete(row)
  if (address.href !== window.location.href) {
    window.history.replaceState(window.history.state, '', address)
  }
}

/** Resolves once the page shows what the new server answered, or DRAWN_MS passed. */
async function pageDrawn(): Promise<void> {
  const until = Date.now() + DRAWN_MS
  const isDrawn = () =>
    document.querySelector('#app > *') !== null &&
    document.querySelector('#app [data-app-pending]') === null &&
    queryClient.isFetching() === 0
  // Drawn twice in a row: a page's first answer may ask for more.
  for (let drawn = 0; drawn < 2 && Date.now() < until; ) {
    await new Promise((resolve) => setTimeout(resolve, CHECK_MS))
    drawn = isDrawn() ? drawn + 1 : 0
  }
}

/**
 * The app goes on, on another server of the church, without starting over:
 * nothing of the last one is kept, `enter` takes the new one, and the app
 * is drawn anew where the user was. The page as it was stays in view
 * meanwhile, where the browser can hold it (a view transition).
 */
export async function changeServer(enter: () => Promise<void>): Promise<void> {
  const change = async () => {
    keepPlace()
    await remountApp(async () => {
      forgetServerState()
      queryClient.clear()
      dropRowsFromAddress()
      await enter()
    })
    await pageDrawn()
    restorePlace()
  }
  if (!document.startViewTransition) return change()
  const transition = document.startViewTransition(change)
  // Skipped (the page hidden, or slow to draw): the change goes on all the same.
  transition.ready.catch(() => {})
  await transition.updateCallbackDone
}
