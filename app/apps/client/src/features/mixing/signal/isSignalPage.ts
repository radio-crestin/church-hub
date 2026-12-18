/** The phone test-signal page (`/signal/<id>`): reached by its link with no sign-in, drawn without the app around it. */
export const isSignalPage = (pathname: string) =>
  /^\/signal\/[0-9a-f]{24}\/?$/.test(pathname)
