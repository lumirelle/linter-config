import { describePackagesApiSnapshots } from 'tsnapi/vitest'

// oxlint-disable-next-line vitest/require-hook
describePackagesApiSnapshots({
  filter({ packageName }) {
    if (['node_modules', '@typescript/native-preview', 'vscode-jsonrpc'].some((str) => packageName.includes(str))) {
      return false
    }
    return true
  },
})
