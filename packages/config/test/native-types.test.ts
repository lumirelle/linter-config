import type { OxlintConfig } from 'oxlint'
import type {
  BlockName,
  Composer,
  ConfigInput,
  JsxOptions,
  ModuleOptions,
  OxlintOptions,
  RuleConfig,
  Rules,
  TargetOptions,
  TypeScriptOptions,
} from '../src/native'
import { describe, expectTypeOf, it } from 'vitest'
import oxlint from '../src/native'

describe('staged native option types', () => {
  it('exports the amended flat option and module shapes', () => {
    const rule: RuleConfig = 'error'
    const rules: Rules = { 'no-console': rule, 'eqeqeq': ['error', 'smart'] }
    const moduleOptions: ModuleOptions = { overrides: rules }
    const targetOptions: TargetOptions = { ...moduleOptions, files: ['src/**/*.tsx'] }
    const typeScriptOptions: TypeScriptOptions = {
      ...moduleOptions,
      overridesTypeAware: { 'typescript/no-floating-promises': 'warn' },
    }
    const jsxOptions: JsxOptions = { a11y: { files: ['src/**/*.{jsx,tsx}'], overrides: rules } }
    const block: BlockName = 'jsx'

    const options: OxlintOptions = {
      javascript: moduleOptions,
      typescript: typeScriptOptions,
      jsx: jsxOptions,
      react: targetOptions,
      nextjs: true,
      vue: false,
      node: false,
      jest: true,
      vitest: { ...targetOptions, overrides: rules },
      typeAware: false,
      typeCheck: true,
      ignores: ['generated/**'],
      overrides: { [block]: rules },
    }

    expectTypeOf(options).toMatchTypeOf<OxlintOptions>()
    expectTypeOf(options.ignores).toMatchTypeOf<
      string[] | ((originals: string[]) => string[]) | undefined
    >()
  })

  it('omits legacy flags and files options on non-target modules', () => {
    const legacyNested: OxlintOptions = {
      // @ts-expect-error the nested flag is gone
      nested: true,
    }
    const legacyRoot: OxlintOptions = {
      // @ts-expect-error the root flag is gone
      root: true,
    }
    const legacyLibrary: OxlintOptions = {
      // @ts-expect-error the old library mode flag is gone
      type: 'lib',
    }
    const javascriptFiles: OxlintOptions = {
      // @ts-expect-error javascript does not accept replacement files
      javascript: { files: ['src/**'] },
    }
    const nodeFiles: OxlintOptions = {
      // @ts-expect-error node does not accept replacement files
      node: { files: ['src/**'] },
    }

    void [legacyNested, legacyRoot, legacyLibrary, javascriptFiles, nodeFiles]
  })

  it('types the factory and variadic native inputs through the Composer', () => {
    type AwaitableInput = ConfigInput | Promise<ConfigInput>
    const inputs: AwaitableInput[] = [
      { files: ['src/**'], rules: { 'no-debugger': 'error' } },
      [false, null, undefined, [{ files: ['deep/**'], rules: { 'no-eval': 'error' } }]],
      Promise.resolve({ files: ['async/**'], rules: { 'no-with': 'error' } }),
    ]

    const composer = oxlint(
      { overrides: { typescript: { 'typescript/no-explicit-any': 'off' } } },
      ...inputs,
    )

    expectTypeOf(composer).toEqualTypeOf<Composer>()
    expectTypeOf(composer).toMatchTypeOf<PromiseLike<OxlintConfig>>()
  })
})
