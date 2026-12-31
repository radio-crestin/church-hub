import type { Plugin } from 'vite'

/**
 * Dev server only. A changed file that is part of an import loop reloads the
 * page instead of being swapped in it: Vite would load the loop's other files
 * a second time, and the page fails on two copies of one context
 * ("usePermissions must be used within a PermissionsProvider"). Most of the
 * app is one such loop (screen-links' startScreenDisplay.ts imports the
 * router), its texts too; a file outside it, and a style, still changes in place.
 */
export function reloadInImportLoop(): Plugin {
  return {
    name: 'church-hub-reload-in-import-loop',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      handler: () => [
        {
          tag: 'script',
          attrs: { type: 'module' },
          // Vite waits for its listeners before it swaps anything: this one never ends.
          children: `import.meta.hot.on('vite:beforeUpdate', ({ updates }) => {
  if (!updates.some((update) => update.isWithinCircularImport)) return
  location.reload()
  return new Promise(() => {})
})`,
        },
      ],
    },
  }
}
