/** A stylesheet imported as its text (`with { type: 'text' }`): Tailwind's, for agent-made components. */
declare module '*.css' {
  const text: string
  export default text
}
