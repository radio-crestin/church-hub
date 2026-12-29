import { LOCAL_PAGE_BRIDGE } from '../utils/localPageBridge'

/** The address of one of the page's own files, or null for one elsewhere. */
function ownFile(address: string | null, base: string): string | null {
  if (!address) return null
  const url = new URL(address, base).href
  return url.startsWith(base) ? url : null
}

async function readText(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.text()
}

/**
 * The page at `base` as one document for a frame that can't load anything
 * from the computer by itself: its scripts and styles written in it, and
 * first of all the bridge (utils/localPageBridge.ts) its requests go through.
 * `placeIn` is the address it takes itself to be at, where nothing answers:
 * what its browser loads by itself never asks the computer in the open.
 */
export async function readLocalPage(
  base: string,
  placeIn: string,
): Promise<string> {
  const page = new DOMParser().parseFromString(
    await readText(base),
    'text/html',
  )
  const scripts = [...page.querySelectorAll('script[src]')].map(
    async (script) => {
      const file = ownFile(script.getAttribute('src'), base)
      if (!file) return
      const code = await readText(file)
      script.removeAttribute('src')
      script.textContent = code.replaceAll('</script', '<\\/script')
    },
  )
  const styles = [...page.querySelectorAll('link[rel~="stylesheet"]')].map(
    async (link) => {
      const file = ownFile(link.getAttribute('href'), base)
      if (!file) return
      const style = page.createElement('style')
      style.textContent = await readText(file)
      link.replaceWith(style)
    },
  )
  await Promise.all([...scripts, ...styles])
  const bridge = page.createElement('script')
  bridge.textContent = LOCAL_PAGE_BRIDGE
  const address = page.createElement('base')
  address.href = placeIn
  page.head.prepend(address, bridge)
  return `<!doctype html>${page.documentElement.outerHTML}`
}
