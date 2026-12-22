<script setup>
defineOptions({ name: 'LegacyCounter' })

let count = 0

function increment() {
  count += 1
}

defineExpose({ count, increment })
</script>

<template>
  <button type="button" @click="increment">Count: {{ count }}</button>
</template>
