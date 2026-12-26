import effects from './effects.json'
import type { BuiltInEffect } from './types'

/** Every effect the engine has, its own utilities among them: what a chain may hold. */
export const ENGINE_EFFECTS = effects as unknown as readonly BuiltInEffect[]

/**
 * The engine's built-in effects, as `fx.effects` gives them: generated from
 * the Rust catalog (app/tauri/crates/hostfx, `HOSTFX_CATALOG_UPDATE=1 cargo
 * test -p church-hub-hostfx --lib the_servers_catalog_json_is_current`), whose
 * test fails while this copy is stale. Listing effects never starts the engine.
 * Utility effects (gain, passthrough, the analyzer, test effects) are the
 * engine's own: not offered.
 */
export const EFFECTS_CATALOG: readonly BuiltInEffect[] = ENGINE_EFFECTS.filter(
  (effect) => effect.category !== 'utility',
)
