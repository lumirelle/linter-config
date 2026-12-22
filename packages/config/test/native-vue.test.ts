import type { Rules } from '../src'
import { describe, expect, it } from 'vitest'
import { conditions, rules as inventory } from '../src/native/rules'
import {
  configSource,
  effectiveGlobals,
  effectiveRules,
  resolveConsumerConfig,
} from './helpers/effective-config'
import { createNativeProject, lintNativeProject, PACKAGE_ENTRY_URL } from './helpers/native-oxlint'

const MODULE_MANIFEST = { name: 'native-consumer', private: true, type: 'module' }

function resolveConfig(
  options: Record<string, unknown>,
  manifest: Record<string, unknown> = MODULE_MANIFEST,
) {
  return resolveConsumerConfig(options, manifest)
}

function asRules(source: object): Rules {
  return { ...source }
}

const VUE_RULES: Rules = asRules(inventory.vue)
const VUE_SCRIPT_SETUP_RULES: Rules = asRules(conditions.vue.javascriptScriptSetup.rules)
const VUE_TYPESCRIPT_SCRIPT_SETUP_RULES: Rules = asRules(conditions.vue.typescriptScriptSetup)
const NODE_RULES: Rules = asRules(inventory.node)

const JAVASCRIPT_VUE_BASELINE: Rules = asRules({
  ...inventory.javascript,
  ...conditions.javascript.typeAware.off,
})

const TYPESCRIPT_VUE_BASELINE: Rules = (() => {
  const typescriptRules: Rules = asRules({
    ...inventory.typescript,
    ...conditions.typescript.typeAware.off,
  })
  const retired = Object.fromEntries(
    Object.keys(JAVASCRIPT_VUE_BASELINE)
      .filter(rule => !(rule in typescriptRules))
      .map(rule => [rule, 'off']),
  )
  return asRules({
    ...JAVASCRIPT_VUE_BASELINE,
    ...retired,
    ...typescriptRules,
  })
})()

function expectedVueRules(typescript: boolean): Rules {
  return {
    ...(typescript ? TYPESCRIPT_VUE_BASELINE : JAVASCRIPT_VUE_BASELINE),
    ...NODE_RULES,
    ...VUE_RULES,
    ...VUE_SCRIPT_SETUP_RULES,
    ...(typescript ? VUE_TYPESCRIPT_SCRIPT_SETUP_RULES : {}),
  }
}

function expectedOutsideVueRules(typescript: boolean): Rules {
  return {
    ...(typescript ? TYPESCRIPT_VUE_BASELINE : JAVASCRIPT_VUE_BASELINE),
    ...NODE_RULES,
  }
}

function diagnosticsFor(
  result: { diagnostics: { file: string; ruleId: string }[] },
  file: string,
): string[] {
  return result.diagnostics.filter(diagnostic => diagnostic.file === file).map(d => d.ruleId)
}

describe('vue rule inventory', () => {
  it('integrates the exact approved Vue selections, script-setup conditions and retirement', async () => {
    const javascriptConfig = resolveConfig({ vue: true }, MODULE_MANIFEST)
    expect(effectiveRules(javascriptConfig, 'src/Plain.vue')).toEqual(expectedVueRules(false))
    expect(effectiveRules(javascriptConfig, 'src/plain.js')).toMatchObject({
      'no-debugger': 'error',
    })
    expect(effectiveRules(javascriptConfig, 'src/plain.js')).not.toHaveProperty(
      'vue/no-arrow-functions-in-watch',
    )

    const typescriptConfig = resolveConfig(
      {},
      {
        name: 'vue-ts-consumer',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )
    expect(effectiveRules(typescriptConfig, 'src/Plain.vue')).toEqual(expectedVueRules(true))
    expect(effectiveRules(typescriptConfig, 'src/Plain.vue')['no-undef']).toBe('off')
    expect(effectiveRules(typescriptConfig, 'src/Plain.vue')).toMatchObject(
      VUE_TYPESCRIPT_SCRIPT_SETUP_RULES,
    )

    const disabled = resolveConfig(
      { typescript: false },
      {
        name: 'vue-js-consumer',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )
    expect(effectiveRules(disabled, 'src/Plain.vue')).toEqual(expectedVueRules(false))
    expect(effectiveRules(disabled, 'src/Plain.vue')['no-undef']).toBe('error')
    expect(effectiveRules(disabled, 'src/Plain.vue')).not.toHaveProperty(
      'vue/define-props-declaration',
    )
  })

  it('scopes every Vue contribution to replacement files while baselines stay outside', async () => {
    const config = resolveConfig(
      {
        javascript: { overrides: { 'no-debugger': 'error', 'no-undef': 'error' } },
        typescript: { overrides: { 'typescript/no-explicit-any': 'error' } },
        vue: {
          files: ['apps/web/**/*.vue'],
          overrides: { 'no-console': 'off', 'vue/no-arrow-functions-in-watch': 'warn' },
        },
        overrides: { vue: { 'vue/require-default-export': 'off' } },
      },
      {
        name: 'scoped-vue-consumer',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )

    const typed = effectiveRules(config, 'apps/web/Card.vue')
    expect(typed).toMatchObject({
      ...VUE_RULES,
      ...VUE_SCRIPT_SETUP_RULES,
      ...VUE_TYPESCRIPT_SCRIPT_SETUP_RULES,
      'vue/no-arrow-functions-in-watch': 'warn',
      'vue/require-default-export': 'off',
      'no-console': 'off',
      'no-undef': 'off',
      'typescript/no-explicit-any': 'error',
    })
    expect(effectiveGlobals(config, 'apps/web/Card.vue')).toEqual(
      conditions.vue.javascriptScriptSetup.globals,
    )

    const outside = effectiveRules(config, 'apps/admin/Card.vue')
    expect(outside['vue/no-arrow-functions-in-watch']).toBeUndefined()
    expect(outside['vue/no-import-compiler-macros']).toBeUndefined()
    expect(outside['vue/define-props-declaration']).toBeUndefined()
    expect(outside['vue/require-default-export']).toBeUndefined()
    expect(outside['typescript/no-explicit-any']).toBe('error')
    expect(outside['no-console']).toEqual(JAVASCRIPT_VUE_BASELINE['no-console'])
    expect(outside['no-debugger']).toBe('error')
    expect(outside['no-undef']).toBe('off')
    expect(effectiveGlobals(config, 'apps/admin/Card.vue')).not.toHaveProperty('defineProps')
    expect(effectiveRules(config, 'apps/web/Card.js')).not.toHaveProperty(
      'vue/no-arrow-functions-in-watch',
    )
    expect(effectiveGlobals(config, 'apps/web/Card.js')).not.toHaveProperty('defineProps')
  })

  it('keeps the JavaScript baseline on excluded Vue files when TypeScript is disabled', async () => {
    const config = resolveConfig(
      { typescript: false, vue: { files: ['apps/web/**/*.vue'] } },
      {
        name: 'scoped-vue-js-consumer',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )

    const inside = effectiveRules(config, 'apps/web/Card.vue')
    expect(inside).toMatchObject({
      ...expectedVueRules(false),
      'no-undef': 'error',
    })
    expect(effectiveGlobals(config, 'apps/web/Card.vue')).toEqual(
      conditions.vue.javascriptScriptSetup.globals,
    )

    const outside = effectiveRules(config, 'apps/admin/Card.vue')
    expect(outside).toEqual(expectedOutsideVueRules(false))
    expect(outside['no-undef']).toBe('error')
    expect(effectiveGlobals(config, 'apps/admin/Card.vue')).not.toHaveProperty('defineProps')
  })
})

describe('vue diagnostics in real Oxlint 1.98 fixtures', () => {
  it('reports JavaScript Vue rules, setup macros and compiler-macro imports', () => {
    const fixture = createNativeProject(
      'lumirelle-native-vue-js-',
      configSource('{}'),
      {
        'src/ArrowWatch.vue': `<script>
export default {
  watch: {
    value: () => {},
  },
}
</script>
`,
        'src/CleanWatch.vue': `<script>
export default {
  watch: {
    value() {
      return this.value
    },
  },
}
</script>
`,
        'src/Macros.vue': `<script setup>
const props = defineProps({ title: String })
const emit = defineEmits(['change'])
defineExpose({ props })
defineOptions({ name: 'Macros' })
defineSlots()
defineModel()
withDefaults(defineProps({ title: String }), { title: '' })
</script>
`,
        'src/ImportMacro.vue': `<script setup>
import { defineProps } from 'vue'
defineProps({ title: String })
</script>
`,
      },
      {
        name: 'vue-js-fixture',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(4)
      expect(diagnosticsFor(result, 'src/ArrowWatch.vue')).toContain(
        'vue/no-arrow-functions-in-watch',
      )
      expect(diagnosticsFor(result, 'src/CleanWatch.vue')).toEqual([])
      expect(diagnosticsFor(result, 'src/Macros.vue')).not.toContain('no-undef')
      expect(diagnosticsFor(result, 'src/ImportMacro.vue')).toContain(
        'vue/no-import-compiler-macros',
      )
    } finally {
      fixture.remove()
    }
  })

  it('layers typed checks in Vue scopes and retires JavaScript-only rules', () => {
    const source = `<script setup lang="ts">
import { ref } from 'vue'
const props = defineProps({ title: String })
const emit = defineEmits(['change'])
const count = ref()
const value: any = props.title
missingName()
emit('change', value)
</script>
`
    const fixture = createNativeProject(
      'lumirelle-native-vue-ts-',
      configSource('{ typescript: true }'),
      {
        'src/Typed.vue': source,
        'src/TypedOk.vue': `<script setup lang="ts">
import { ref } from 'vue'

interface Props { title: string }

const { title } = defineProps<Props>()
const emit = defineEmits<{ change: [value: string] }>()
const count = ref<number>(0)
const value: string = title
emit('change', value)
</script>
`,
      },
      {
        name: 'vue-ts-forced',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(2)
      const typed = diagnosticsFor(result, 'src/Typed.vue')
      expect(typed).toContain('vue/define-props-declaration')
      expect(typed).toContain('vue/define-emits-declaration')
      expect(typed).toContain('vue/require-typed-ref')
      expect(typed).toContain('typescript/no-explicit-any')
      expect(typed).not.toContain('no-undef')
      expect(diagnosticsFor(result, 'src/TypedOk.vue')).toEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('honors explicit TypeScript disable and custom Vue rule options', () => {
    const fixture = createNativeProject(
      'lumirelle-native-vue-disable-',
      configSource(`{
  typescript: false,
  vue: {
    overrides: {
      'vue/define-props-declaration': ['error', 'runtime'],
    },
  },
}`),
      {
        'src/Props.vue': `<script setup lang="ts">
const props = defineProps({ title: String })
missingName(props.title)
</script>
`,
      },
      {
        name: 'vue-ts-disabled',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      const rules = diagnosticsFor(result, 'src/Props.vue')
      expect(rules).toContain('no-undef')
      expect(rules).not.toContain('vue/define-props-declaration')
      expect(rules).not.toContain('typescript/no-explicit-any')
    } finally {
      fixture.remove()
    }

    const typed = createNativeProject(
      'lumirelle-native-vue-options-',
      configSource(`{
  typescript: true,
  vue: {
    overrides: {
      'vue/define-props-declaration': ['error', 'runtime'],
    },
  },
}`),
      {
        'src/Runtime.vue': `<script setup lang="ts">
const props = defineProps({ title: String })
const value: string = props.title
</script>
`,
        'src/TypeBased.vue': `<script setup lang="ts">
interface Props { title: string }
const props = defineProps<Props>()
const value: string = props.title
</script>
`,
      },
      {
        name: 'vue-ts-options',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
      },
    )
    try {
      const result = lintNativeProject(typed.directory, ['src'])
      expect(result.status).toBe(1)
      expect(diagnosticsFor(result, 'src/Runtime.vue')).not.toContain(
        'vue/define-props-declaration',
      )
      expect(diagnosticsFor(result, 'src/TypeBased.vue')).toContain('vue/define-props-declaration')
    } finally {
      typed.remove()
    }
  })

  it('scopes Vue checks and macro globals while baselines remain outside and restores no-undef', () => {
    const fixture = createNativeProject(
      'lumirelle-native-vue-restore-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({}, {
  files: ['src/plain/**/*.vue'],
  rules: { 'no-undef': 'error', 'no-debugger': 'warn' },
})
`,
      {
        'src/plain/Plain.vue': `<script>
missingName()
debugger
</script>
`,
        'src/plain/Macro.vue': `<script setup>
defineModel()
</script>
`,
        'src/typed/Typed.vue': `<script setup lang="ts">
const value: any = 1
missingName()
</script>
`,
      },
      {
        name: 'vue-mixed-fixture',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(3)
      const plain = diagnosticsFor(result, 'src/plain/Plain.vue')
      expect(plain).toContain('no-undef')
      expect(plain).toContain('no-debugger')
      expect(plain).not.toContain('typescript/no-explicit-any')
      const typed = diagnosticsFor(result, 'src/typed/Typed.vue')
      expect(typed).toContain('typescript/no-explicit-any')
      expect(typed).not.toContain('no-undef')
      expect(
        result.diagnostics.find(
          item => item.file === 'src/plain/Plain.vue' && item.ruleId === 'no-debugger',
        )?.severity,
      ).toBe('warning')
    } finally {
      fixture.remove()
    }

    const narrowed = createNativeProject(
      'lumirelle-native-vue-narrowed-',
      configSource(
        `{ vue: { files: ['src/typed/**/*.vue'], overrides: { 'no-console': 'off' } } }`,
      ),
      {
        'src/outside/Macro.vue': `<script setup>
defineModel()
</script>
`,
        'src/outside/Arrow.vue': `<script>
export default { watch: { value: () => {} } }
</script>
`,
        'src/outside/Console.vue': `<script>
console.log('outside')
</script>
`,
        'src/outside/Typed.vue': `<script setup lang="ts">
const value: any = 1
missingName()
</script>
`,
        'src/typed/Inside.vue': `<script setup lang="ts">
defineModel()
const value: any = 1
console.log(value)
</script>
`,
      },
      {
        name: 'vue-narrowed-fixture',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(narrowed.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(5)
      const macro = diagnosticsFor(result, 'src/outside/Macro.vue')
      expect(macro).not.toContain('no-undef')
      expect(macro.filter(ruleId => ruleId.startsWith('vue/'))).toEqual([])
      expect(diagnosticsFor(result, 'src/outside/Arrow.vue')).not.toContain(
        'vue/no-arrow-functions-in-watch',
      )
      expect(diagnosticsFor(result, 'src/outside/Console.vue')).toContain('no-console')
      const outsideTyped = diagnosticsFor(result, 'src/outside/Typed.vue')
      expect(outsideTyped).toContain('typescript/no-explicit-any')
      expect(outsideTyped).not.toContain('no-undef')
      const inside = diagnosticsFor(result, 'src/typed/Inside.vue')
      expect(inside).not.toContain('no-undef')
      expect(inside).not.toContain('no-console')
      expect(inside).toContain('typescript/no-explicit-any')
    } finally {
      narrowed.remove()
    }
  })
})
