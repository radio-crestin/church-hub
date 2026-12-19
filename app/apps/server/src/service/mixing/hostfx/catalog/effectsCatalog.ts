import effects from './effects.json'
import type { BuiltInEffect } from './types'

/**
 * The engine's built-in effects, as `fx.effects` gives them: generated from
 * the Rust catalog (app/tauri/crates/hostfx, `HOSTFX_CATALOG_UPDATE=1 cargo
 * test -p church-hub-hostfx --lib the_servers_catalog_json_is_current`), whose
 * test fails while this copy is stale. Listing effects never starts the engine.
 * Utility effects (gain, passthrough, the analyzer, test effects) are the
 * engine's own: not offered.
 */
export const EFFECTS_CATALOG: readonly BuiltInEffect[] = (
  effects as unknown as BuiltInEffect[]
).filter((effect) => effect.category !== 'utility')
