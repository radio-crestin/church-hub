let release: () => void = () => {}
let allowed: Promise<void> = Promise.resolve()

/**
 * Holds the app's start (`router.tsx`) until releaseAppStart: the web app
 * loads the app's code while it is still finding its server, and mounts it
 * once that server is reached. Call it before importing the router.
 */
export function holdAppStart(): void {
  allowed = new Promise((resolve) => {
    release = resolve
  })
}

/** Lets a held start go on (nothing to do if none is held). */
export function releaseAppStart(): void {
  release()
}

/** Resolves once the app may start: at once, unless a start is held. */
export const appStartAllowed = (): Promise<void> => allowed
