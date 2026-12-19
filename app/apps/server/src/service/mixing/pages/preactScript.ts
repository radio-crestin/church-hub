import { inlineScript } from './inlineScript'
import { preactRuntime } from './preactRuntime' with { type: 'macro' }

/** Preact as React and ReactDOM, ready to inline in a frame's <script>. */
export const PREACT_SCRIPT = inlineScript(preactRuntime())
