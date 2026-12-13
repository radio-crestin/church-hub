/** A page's route shown on its own, without the sidebar (a page window). */
export function standaloneRoute(route: string): string {
  return `${route}${route.includes('?') ? '&' : '?'}standalone=true`
}
