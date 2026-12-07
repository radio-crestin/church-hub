/** The error the server and the sign-ins give when the backend doesn't answer. */
export const SERVICE_UNREACHABLE = 'service_unreachable'

/** Whether a failure (an Error, its message, or a server error code) is that one. */
export function isServiceUnreachable(failure: unknown): boolean {
  const message = failure instanceof Error ? failure.message : failure
  return message === SERVICE_UNREACHABLE
}
