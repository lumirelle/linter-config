<script setup>
defineOptions({ name: 'LegacyMacro' })

const label = 'legacy'
defineExpose({ label })
</script>

<template>
  <p>{{ label }}</p>
</template>
