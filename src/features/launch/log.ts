import 'server-only'

/** A code and never the message: that can quote a row, with somebody's name in it. An answer that never came has no code. */
export const logFailure = (scope: string, error: { code?: string }): void =>
  console.error({ scope: `launch.${scope}`, code: error.code || 'no_answer' })
