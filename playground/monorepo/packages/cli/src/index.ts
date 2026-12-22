import { greet } from '@lumirelle/example-monorepo-core'

/** Formats a welcome message for the CLI. */
export function welcome(name: string): string {
  return `${greet(name)} Welcome to the monorepo.`
}
