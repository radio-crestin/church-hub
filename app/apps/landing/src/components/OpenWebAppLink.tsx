import { usePage } from './PageContext'
import { DASHBOARD_URL } from '../site'

/**
 * The hero's second action, beside the download: the web app, which opens
 * on the browser's church, or as a guest when it has none (its own entry,
 * placeApp and startWebApp in the client).
 */
export function OpenWebAppLink() {
  const { hero } = usePage().strings
  return (
    <a href={DASHBOARD_URL} className="button-secondary focus-ring cta-web-app">
      {hero.openWebApp}
    </a>
  )
}
