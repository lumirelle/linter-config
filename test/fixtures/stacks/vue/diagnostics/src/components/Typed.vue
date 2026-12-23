<script setup lang="ts">
import { ref } from 'vue'

const { title } = defineProps({ title: String })
const count = ref()
const value: any = title ?? count.value
</script>

<template>
  <div>{{ value }}</div>
</template>
