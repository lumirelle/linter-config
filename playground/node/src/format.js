import { join } from 'node:path'

export function formatLabel(base, name) {
  return join(base, name)
}
