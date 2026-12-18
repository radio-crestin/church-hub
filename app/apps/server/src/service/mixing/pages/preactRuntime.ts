import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Preact and its hooks (their UMD builds) as one script that sets the
 * globals React (createElement = h, Fragment, the hooks…) and ReactDOM
 * (render, createRoot). A Bun macro (`with { type: 'macro' }`): it runs when
 * the server is bundled, so the compiled sidecar carries the text and needs
 * no node_modules. preact's package exports hide its dist files from
 * `import … with { type: 'text' }`, hence the macro.
 */
export function preactRuntime(): string {
  const preact = dirname(
    Bun.resolveSync('preact/package.json', import.meta.dir),
  )
  return [
    readFileSync(join(preact, 'dist', 'preact.min.umd.js'), 'utf8'),
    readFileSync(join(preact, 'hooks', 'dist', 'hooks.umd.js'), 'utf8'),
    'window.React = Object.assign({}, preact, preactHooks, { createElement: preact.h, Fragment: preact.Fragment });',
    'window.ReactDOM = { render: preact.render, createRoot: function (el) { return { render: function (node) { preact.render(node, el); }, unmount: function () { preact.render(null, el); } }; } };',
  ].join('\n')
}
