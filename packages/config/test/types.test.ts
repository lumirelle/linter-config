import type { OxlintConfig } from 'oxlint'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type {
  BlockName,
  Composer,
  ConfigInput,
  JsxOptions,
  ModuleOptions,
  OxfmtConfig,
  OxfmtOptions,
  OxlintOptions,
  RuleConfig,
  Rules,
  TargetOptions,
  TypeScriptOptions,
} from '../src'
import { oxfmt, oxlint } from '../src'

describe('native public option types', () => {
  it('preserves native formatter types and accepts an ignore callback', () => {
    expectTypeOf<OxfmtOptions['printWidth']>().toEqualTypeOf<number | undefined>()
    expectTypeOf<OxfmtOptions['sortImports']>().toEqualTypeOf<OxfmtConfig['sortImports']>()
    expectTypeOf(oxfmt({ ignorePatterns: (patterns) => patterns })).toEqualTypeOf<OxfmtConfig>()
  })

  it('exports the amended flat option and module shapes', () => {
    const rule: RuleConfig = 'error'
    const rules: Rules = { 'no-console': rule, eqeqeq: ['error', 'smart'] }
    const moduleOptions: ModuleOptions = { overrides: rules }
    const targetOptions: TargetOptions = { ...moduleOptions, files: ['src/**/*.tsx'] }
    const typeScriptOptions: TypeScriptOptions = {
      ...moduleOptions,
      overridesTypeAware: { 'typescript/no-floating-promises': 'warn' },
    }
    const jsxOptions: JsxOptions = { a11y: { files: ['src/**/*.{jsx,tsx}'], overrides: rules } }
    const block: BlockName = 'jsx'

    const options: OxlintOptions = {
      type: 'app',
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

    expectTypeOf(options).toExtend<OxlintOptions>()
    expectTypeOf<OxlintOptions['type']>().toEqualTypeOf<'lib' | 'app' | undefined>()
    expectTypeOf(options.ignores).toExtend<string[] | ((originals: string[]) => string[]) | undefined>()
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
    const libraryType: OxlintOptions = { type: 'lib' }
    const javascriptFiles: OxlintOptions = {
      // @ts-expect-error javascript does not accept replacement files
      javascript: { files: ['src/**'] },
    }
    const nodeFiles: OxlintOptions = {
      // @ts-expect-error node does not accept replacement files
      node: { files: ['src/**'] },
    }

    expect([legacyNested, legacyRoot, libraryType, javascriptFiles, nodeFiles]).toHaveLength(5)
  })

  it('types the factory and variadic native inputs through the Composer', () => {
    type AwaitableInput = ConfigInput | Promise<ConfigInput>
    const inputs: AwaitableInput[] = [
      { files: ['src/**'], rules: { 'no-debugger': 'error' } },
      [false, null, undefined, [{ files: ['deep/**'], rules: { 'no-eval': 'error' } }]],
      Promise.resolve({ files: ['async/**'], rules: { 'no-with': 'error' } }),
    ]

    const composer = oxlint({ overrides: { typescript: { 'typescript/no-explicit-any': 'off' } } }, ...inputs)

    expectTypeOf(composer).toEqualTypeOf<Composer>()
    expectTypeOf(composer).toExtend<PromiseLike<OxlintConfig>>()
  })
})
