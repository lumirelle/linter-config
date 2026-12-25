import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

function readConfig(name: string): string {
  return readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), 'utf8')
}

describe('ts tsconfig', () => {
  it('should match snapshot', () => {
    expect(readConfig('tsconfig.ts.json')).toMatchInlineSnapshot(`
      "{
        "compilerOptions": {
          // Language and Environment
          "target": "ESNext",
          "lib": ["ESNext"],
          "moduleDetection": "force",

          // Modules
          "module": "preserve",
          "resolveJsonModule": true,
          "allowArbitraryExtensions": true,
          "allowImportingTsExtensions": true,

          // Type Checking
          "noImplicitOverride": true,
          "noUncheckedIndexedAccess": true,

          // Emit
          "noEmit": true,

          // Interop Constraints
          "verbatimModuleSyntax": true,

          // Completeness
          "skipLibCheck": true
        }
      }
      "
    `)
  })
})

describe('vue tsconfig', () => {
  it('should match snapshot', () => {
    expect(readConfig('tsconfig.vue.json')).toMatchInlineSnapshot(`
      "{
        "extends": "./tsconfig.ts.json",
        "contentMappers": [
          {
            "package": "@vue/content-mapper",
            "extensions": [".vue"]
          },
          {
            "package": "@vue/content-mapper",
            "extensions": [".vue.md"],
            "options": {
              "format": "vitepress"
            }
          }
        ],
        "compilerOptions": {
          "jsx": "preserve",
          "jsxImportSource": "vue",
          "lib": [
            // See https://github.com/vuejs/tsconfig/blob/main/tsconfig.dom.json#L5-L11.
            //
            // Target ES2022 to align with Vite.
            // <https://vite.dev/config/build-options.html#build-target>
            // Support for newer versions of language built-ins are
            // left for the users to include, because that would require:
            //   - either the project doesn't need to support older versions of browsers;
            //   - or the project has properly included the necessary polyfills.
            "ES2022",
            "DOM"
          ]
        }
      }
      "
    `)
  })
})

describe('react tsconfig', () => {
  it('should match snapshot', () => {
    expect(readConfig('tsconfig.react.json')).toMatchInlineSnapshot(`
      "{
        "extends": "./tsconfig.ts.json",
        "compilerOptions": {
          "jsx": "react-jsx",
          "lib": [
            // Target ES2022 to align with Vite.
            // <https://vite.dev/config/build-options.html#build-target>
            // Support for newer versions of language built-ins are
            // left for the users to include, because that would require:
            //   - either the project doesn't need to support older versions of browsers;
            //   - or the project has properly included the necessary polyfills.
            "ES2022",
            "DOM"
          ]
        }
      }
      "
    `)
  })
})
