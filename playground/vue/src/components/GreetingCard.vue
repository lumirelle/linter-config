<script setup lang="ts">
import { ref } from 'vue'

interface Props {
  label: string
}

const { label } = defineProps<Props>()
const emit = defineEmits<{ select: [label: string] }>()
const title = ref<string>(label)

function selectLabel(): void {
  emit('select', title.value)
}
</script>

<template>
  <section>
    <h2>{{ title }}</h2>
    <button type="button" @click="selectLabel">Select {{ label }}</button>
  </section>
</template>
