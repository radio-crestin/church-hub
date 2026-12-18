import { MixingInputError } from '../console/mixingErrors'

interface BuildMessage {
  message: string
  position: { line: number; column: number } | null
}

let transpiler: Bun.Transpiler | null = null

/**
 * JSX or TSX to plain script, with classic JSX (React.createElement on the
 * page's global, so it needs no module loader). A syntax error is the
 * agent's, with its line and column.
 */
export function transpileJsx(jsx: string): string {
  transpiler ??= new Bun.Transpiler({
    loader: 'tsx',
    target: 'browser',
    tsconfig: {
      compilerOptions: {
        jsx: 'react',
        jsxFactory: 'React.createElement',
        jsxFragmentFactory: 'React.Fragment',
      },
    },
  })
  try {
    return transpiler.transformSync(jsx)
  } catch (error) {
    if (!(error instanceof AggregateError)) throw error
    const messages = (error.errors as BuildMessage[]).map((message) =>
      message.position
        ? `${message.message} (line ${message.position.line}, column ${message.position.column})`
        : message.message,
    )
    throw new MixingInputError(
      `The page's JSX doesn't compile: ${messages.join('; ')}`,
    )
  }
}
