/**
 * `routes/mixing-hostfx-plugins.ts` in the browser build: installing a
 * plug-in writes into the PC's own plug-in folder for its audio engine, so
 * `/api/mixing` is the PC's alone (pcOnlyRoutes.ts).
 */
export async function handleMixingHostFxPluginRoutes(): Promise<Response | null> {
  return null
}
