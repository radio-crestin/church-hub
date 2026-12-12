/** Why a typed value was not saved, under its field. */
export function FieldError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="mt-1 text-xs font-medium text-fg">
      {message}
    </p>
  )
}
